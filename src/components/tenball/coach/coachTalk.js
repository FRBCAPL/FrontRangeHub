/**
 * Pool-coach wording for the pattern card and shot buttons.
 * The planner still picks the shot. This only says it the way a coach would.
 */

const POCKET_TALK = {
  'top-left': 'the top-left corner',
  'top-right': 'the top-right corner',
  'bottom-left': 'the bottom-left corner',
  'bottom-right': 'the bottom-right corner',
  'top-center': 'the top side pocket',
  'bottom-center': 'the bottom side pocket'
};

const POCKET_SHORT = {
  'top-left': 'top left',
  'top-right': 'top right',
  'bottom-left': 'bottom left',
  'bottom-right': 'bottom right',
  'top-center': 'top side',
  'bottom-center': 'bottom side'
};

export function spokenPocket(pocketId) {
  return POCKET_TALK[pocketId] || 'the pocket';
}

export function shortPocket(pocketId) {
  return POCKET_SHORT[pocketId] || 'pocket';
}

/** Cut angle in radians, from the cue line to the contact line. */
export function spokenCut(cut) {
  const angle = Number(cut) || 0;
  if (angle < 0.2) return 'straight-in';
  if (angle < 0.42) return 'a slight cut';
  if (angle < 0.7) return 'a half-ball hit';
  return 'a thin cut';
}

export function spokenTip(shot) {
  const follow = Number(shot?.follow) || 0;
  if (follow > 0.2) return 'follow';
  if (follow < -0.2) return 'a touch of draw';
  return 'center ball';
}

export function spokenPace(power) {
  const pct = Math.round((Number(power) || 0) * 100);
  if (power < 0.28) return `soft pocket speed, about ${pct}%`;
  if (power < 0.44) return `pocket speed, about ${pct}%`;
  return `a firm stroke, about ${pct}%`;
}

function joinTalk(bits) {
  if (bits.length <= 1) return bits[0] || '';
  if (bits.length === 2) return `${bits[0]} and ${bits[1]}`;
  return `${bits.slice(0, -1).join(', ')}, and ${bits[bits.length - 1]}`;
}

/** Why a direct pot is off, from the table rather than the current aim. */
export function coverTalk(tableRead, ballId) {
  if (!tableRead || ballId == null) return '';
  if (!tableRead.directOpen && tableRead.directBlockerId != null) {
    return `The ${tableRead.directBlockerId} is in front of the ${ballId}.`;
  }
  const covers = tableRead.covers || [];
  if (!covers.length) {
    return tableRead.directOpen
      ? `You can hit the ${ballId}, and no pocket is on from this angle.`
      : '';
  }
  const bits = covers.map((cover) => (
    `the ${cover.blockerId} covers ${spokenPocket(cover.pocketId)}`
  ));
  const joined = joinTalk(bits);
  return `You can hit the ${ballId}. ${joined[0].toUpperCase()}${joined.slice(1)}.`;
}

function railPhrase(shot) {
  const rails = Number(shot?.leaveEnd?.rails) || 0;
  if (rails >= 2) return 'two rails';
  if (rails === 1) return 'one rail';
  return '';
}

function leaveSentence(shot, nextId) {
  if (nextId == null) return '';
  const rails = railPhrase(shot);
  const railBit = rails ? ` ${rails}` : '';
  if (shot.leaveNote === 'toward') {
    return rails
      ? `The cue ball goes${railBit} and comes into the ${nextId}.`
      : `The cue ball rolls toward the ${nextId} and leaves you a shot.`;
  }
  if (shot.leaveNote === 'short') {
    return `The cue ball stays short. You'll be close, and the ${nextId} is still the next ball.`;
  }
  if (shot.shapeOpen) {
    return `The cue ball comes off the line the other way. You still have a shot on the ${nextId}.`;
  }
  return `The cue ball finishes away from the ${nextId}. Make the ball, then play the shot you have.`;
}

function strokeWhy(shot, nextId) {
  const tip = spokenTip(shot);
  if (shot.scratchRisk) {
    return 'Watch the cue ball. It finishes close to a pocket, so stay at pocket speed.';
  }
  if (nextId == null) {
    return `${tip[0].toUpperCase()}${tip.slice(1)}, ${spokenPace(shot.power)}. Tap the shot to set the line, then stroke it yourself.`;
  }
  if (shot.leaveNote === 'toward' && tip === 'center ball') {
    return `Center ball is enough. The natural angle does the work for the ${nextId}.`;
  }
  if (shot.leaveNote === 'toward' && tip === 'a touch of draw') {
    return `Draw brings the cue ball back onto the ${nextId}.`;
  }
  if (shot.leaveNote === 'toward') {
    return `Follow carries the cue ball on for the ${nextId}.`;
  }
  if (shot.shapeOpen && tip === 'a touch of draw') {
    return `Use draw so the cue ball does not run farther off the line.`;
  }
  if (shot.shapeOpen && tip === 'follow') {
    return `Follow holds the leave you can still play on the ${nextId}.`;
  }
  if (shot.shapeOpen) {
    return `Center ball is the simple stroke. Take the angle the ${nextId} gives you.`;
  }
  if (shot.leaveNote === 'short') {
    return `Stay at pocket speed. Extra pace will not buy you the ${nextId} from here.`;
  }
  return `Play the make cleanly. The leave on the ${nextId} is the hard part.`;
}

export function coachOptionCopy(shot, index = 0) {
  if (!shot) return { label: '', detail: '' };
  if (shot.safety) {
    return {
      label: `Safety on the ${shot.ballId}`,
      detail: `${shot.cutLabel === 'thin hit' ? 'Thin hit' : 'Soft hit'} · hide the cue · ${Math.round((shot.power || 0) * 100)}%`
    };
  }
  if (shot.kind === 'kick' || shot.kind === 'kickhit') {
    return {
      label: shot.pocketId ? `Kick the ${shot.ballId} · ${shortPocket(shot.pocketId)}` : `Kick to the ${shot.ballId}`,
      detail: `Center ball · ${Math.round((shot.power || 0) * 100)}%`
    };
  }
  if (shot.kind === 'hit' || !shot.pocketId) {
    return {
      label: `Hit the ${shot.ballId}`,
      detail: `Legal hit · soft · ${Math.round((shot.power || 0) * 100)}%`
    };
  }
  const prefix = index === 0 ? 'Play' : 'Also';
  return {
    label: `${prefix} the ${shot.ballId} · ${shortPocket(shot.pocketId)}`,
    detail: `${spokenCut(shot.cut)} · ${spokenTip(shot)} · ${Math.round((shot.power || 0) * 100)}%`
  };
}

/**
 * @param {object|null} recommended
 * @param {object[]} legal
 * @param {{ safetyOffered?: boolean }} [opts]
 */
export function buildCoachCard(recommended, legal, opts = {}) {
  if (!recommended) {
    const lowest = legal?.[0];
    return {
      title: 'Coach',
      line: lowest
        ? `No clear path to the ${lowest.id}. Get a legal hit, even if it has to come off a rail.`
        : 'No legal ball is on the table.',
      tip: 'Read the table first: the legal ball, then the leave for the next one.',
      ready: false
    };
  }

  const pattern = recommended.pattern || null;
  const nextId = pattern?.nextBallId ?? recommended.nextBallId ?? null;
  const thenId = pattern?.thenBallId ?? null;

  const tableLine = coverTalk(opts.tableRead, recommended.ballId);

  if (recommended.safety) {
    const hit = `Hit the ${recommended.ballId} ${recommended.cutLabel === 'thin hit' ? 'thin' : 'full enough to move it'}, soft, and leave the cue ball safe.`;
    return {
      title: `Play safe on the ${recommended.ballId}`,
      line: tableLine ? `${tableLine} ${hit}` : `No high-percentage pot from here. ${hit}`,
      tip: 'A safety is the percentage play. Tap it to set the line, then stroke it yourself.',
      ready: false,
      mode: 'pattern',
      ballId: recommended.ballId,
      pocketId: null
    };
  }

  if (recommended.kind === 'kick' || recommended.kind === 'kickhit') {
    const pocketBit = recommended.pocketId ? ` into ${spokenPocket(recommended.pocketId)}` : '';
    const kickLead = opts.tableRead?.directOpen
      ? (tableLine || `The pockets on the ${recommended.ballId} are covered.`)
      : (tableLine || 'The direct line is blocked.');
    return {
      title: recommended.pocketId
        ? `Kick the ${recommended.ballId}${pocketBit}`
        : `Kick to the ${recommended.ballId}`,
      line: `${kickLead} Come off the rail, center ball, ${spokenPace(recommended.power)}.`,
      tip: 'Kick shots need a clean rail first. Tap the kick to set the line, then stroke it yourself.',
      ready: false,
      mode: 'pattern',
      ballId: recommended.ballId,
      pocketId: recommended.pocketId || null
    };
  }

  if (!recommended.pocketId) {
    return {
      title: `Get a legal hit on the ${recommended.ballId}`,
      line: tableLine
        ? `${tableLine} Center ball, soft, and make sure you hit the ${recommended.ballId} first.`
        : `Nothing clean to pot. Center ball, soft, and make sure you hit the ${recommended.ballId} first.`,
      tip: 'A legal hit keeps the inning. Tap it to set the line, then stroke it yourself.',
      ready: false,
      mode: 'pattern',
      ballId: recommended.ballId,
      pocketId: null
    };
  }

  const cut = spokenCut(recommended.cut);
  const tipName = spokenTip(recommended);
  const leave = leaveSentence(recommended, nextId);
  const thenBit = thenId != null ? ` After that, the ${thenId}.` : '';
  const nextPocket = pattern?.nextPocketId && recommended.leaveNote === 'toward'
    ? ` The ${nextId} can go in ${spokenPocket(pattern.nextPocketId)}.`
    : '';

  let tip = strokeWhy(recommended, nextId);
  if (recommended.cut >= 0.7) {
    tip = `This is a thin cut. Pocket it only if you trust the line. ${tip}`;
  } else if (opts.safetyOffered && recommended.cut >= 0.55) {
    tip = `${tip} If the cut looks thin from your stance, play the safety instead.`;
  }
  tip = `${tip} Tap the shot to set the line. You still shoot it.`;

  return {
    title: `Play the ${recommended.ballId} in ${spokenPocket(recommended.pocketId)}`,
    line: `${cut[0].toUpperCase()}${cut.slice(1)}. ${tipName[0].toUpperCase()}${tipName.slice(1)}, ${spokenPace(recommended.power)}. ${leave}${nextPocket}${thenBit}`.trim(),
    tip,
    ready: false,
    mode: 'pattern',
    ballId: recommended.ballId,
    pocketId: recommended.pocketId
  };
}
