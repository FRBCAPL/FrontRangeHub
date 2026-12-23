/**
 * Host-side instructional foul copy (presentation mapping).
 * Rules emit structured foul codes; this module maps them to coaching tips.
 * No React / DOM — pure strings for the host tip/splash layer.
 */

/**
 * @param {object} args
 * @param {string} args.foulCode
 * @param {'rotation'|'eightball'|'onepocket'} args.family
 * @param {1|2} args.fouledPlayer
 * @param {string} args.fouledName
 * @param {string} args.incomingName
 * @param {number|null} [args.nextBallId]
 * @param {number|null} [args.firstBallHitId] object ball the cue contacted first
 * @param {boolean} [args.threeFoulLoss]
 * @param {boolean} [args.threeFoulWarnNow]
 * @param {boolean} [args.allowPushOutAfterBreakFoul]
 * @param {boolean} [args.tableOpen]
 * @param {boolean} [args.onEight]
 * @param {string|null} [args.shooterGroup] solids|stripes
 * @param {boolean} [args.illegalBreak] CSI 8-ball 2-3-3 (re-rack choice, not BIH)
 * @param {number|null} [args.spottedMoneyBallId] illegally pocketed money ball being spotted
 */
export function buildFoulInstruction({
  foulCode,
  family,
  fouledName,
  incomingName,
  nextBallId = null,
  firstBallHitId = null,
  threeFoulLoss = false,
  threeFoulWarnNow = false,
  allowPushOutAfterBreakFoul = false,
  tableOpen = false,
  onEight = false,
  shooterGroup = null,
  illegalBreak = false,
  spottedMoneyBallId = null
}) {
  const isEight = family === 'eightball';
  const isOnePocket = family === 'onepocket';
  const isStraightPool = family === 'straightpool';

  // Straight Pool-specific foul messages
  if (isStraightPool) {
    return buildStraightPoolFoulInstruction({
      foulCode, fouledName, incomingName, threeFoulWarnNow
    });
  }
  const ballNote = isEight
    ? (onEight
      ? ' The 8-ball is the ball to hit.'
      : tableOpen
        ? ' The table is still open.'
        : shooterGroup
          ? ` Hit a ${shooterGroup === 'solids' ? 'solid' : 'stripe'} ball first.`
          : '')
    : (nextBallId ? ` The ${nextBallId}-ball is still the ball to hit first.` : '');

  // CSI 2-3-3: illegal break takes precedence — re-rack choice, never BIH.
  if (illegalBreak && isEight) {
    return {
      foulReason: 'Illegal break — need a pocketed ball or four object balls to a rail',
      foulTip: `Illegal break. ${incomingName} chooses who breaks the re-rack. No ball in hand.`,
      tipId: 'illegal-break',
      headline: 'Illegal break',
      splashPrimary: 'Illegal break',
      handLine: `${incomingName} chooses who breaks`
    };
  }

  let foulReason = 'That shot was a foul';
  if (foulCode === 'scratch') foulReason = 'The cue ball was pocketed';
  else if (foulCode === 'wrong_ball_first' || foulCode === 'break_wrong_ball_first') {
    foulReason = isEight
      ? 'The wrong ball was hit first'
      : (nextBallId && firstBallHitId != null && firstBallHitId !== nextBallId
        ? `Hit the ${firstBallHitId}-ball first — must hit the ${nextBallId} first`
        : (nextBallId ? `The ${nextBallId}-ball had to be hit first` : 'The wrong ball was hit first'));
  } else if (foulCode === 'break_cushion_first') {
    foulReason = isEight
      ? 'The cue ball hit a rail before the rack'
      : 'The cue ball hit a rail before the 1-ball';
  } else if (foulCode === 'break_insufficient_cushions') {
    foulReason = isOnePocket
      ? 'Illegal break — need a scored ball or a cushion after contact'
      : 'Break foul — no ball pocketed and fewer than four object balls hit a rail';
  } else if (foulCode === 'no_contact') foulReason = 'The cue ball missed every ball';
  else if (foulCode === 'no_rail_contact') foulReason = 'No ball reached a rail after the hit';

  const incomingNote = isOnePocket
    ? (foulCode === 'scratch'
      ? `${incomingName} has ball in hand behind the head string.`
      : `${incomingName} accepts the table in position.`)
    : `${incomingName} has ball in hand.`;

  // One Pocket: always name the fouler. "${incoming}'s shot" alone reads as if they fouled.
  const opSpotLine = isOnePocket && fouledName
    ? ` Spot one ball for ${fouledName}.`
    : (isOnePocket ? ' Spot one ball.' : '');

  let foulTip = `Foul. ${incomingNote}${ballNote}`;
  if (threeFoulLoss) {
    foulTip = `That is three fouls in a row. ${fouledName} loses the game.`;
  } else if (foulCode === 'scratch') {
    foulTip = isOnePocket
      ? `${fouledName} scratched.${opSpotLine} ${incomingName} has ball in hand behind the head string.`
      : `Scratch. The cue ball went in. ${incomingName} has ball in hand anywhere.${ballNote}`;
  } else if (foulCode === 'wrong_ball_first' || foulCode === 'break_wrong_ball_first') {
    foulTip = isEight
      ? `Wrong ball first. ${incomingName} has ball in hand.${ballNote}`
      : (nextBallId && firstBallHitId != null && firstBallHitId !== nextBallId
        ? `Cue hit the ${firstBallHitId}-ball first; the ${nextBallId}-ball must be first. ${incomingName} has ball in hand.`
        : (nextBallId
          ? `The ${nextBallId}-ball had to be hit first. Hitting another ball is a foul, and ${incomingName} has ball in hand.`
          : `The wrong ball was hit first. ${incomingName} has ball in hand.`));
  } else if (foulCode === 'break_cushion_first') {
    foulTip = isEight
      ? `Break foul: the cue ball hit a cushion before the rack. ${incomingName} has ball in hand.`
      : `Break foul: the cue ball hit a cushion before the 1-ball. ${incomingName} has ball in hand.`;
  } else if (foulCode === 'break_insufficient_cushions') {
    foulTip = isOnePocket
      ? `${fouledName} — illegal break.${opSpotLine} ${incomingNote}`
      : `Break foul: no ball was pocketed and fewer than four object balls hit a rail. ${incomingName} has ball in hand.`;
  } else if (foulCode === 'no_contact') {
    foulTip = isOnePocket
      ? `${fouledName} missed every ball.${opSpotLine} ${incomingNote}`
      : `The cue ball missed every ball.${ballNote} ${incomingName} has ball in hand.`;
  } else if (foulCode === 'no_rail_contact') {
    foulTip = isOnePocket
      ? `${fouledName} — no rail after contact.${opSpotLine} ${incomingNote}`
      : `After the hit, a ball has to reach a rail or be pocketed. This is a foul. ${incomingName} has ball in hand.`;
  }

  // CSI rotation: illegally pocketed money ball is spotted — never a win on that stroke.
  if (
    !isEight
    && !isOnePocket
    && !isStraightPool
    && !threeFoulLoss
    && typeof spottedMoneyBallId === 'number'
  ) {
    foulTip = `${foulTip} The ${spottedMoneyBallId}-ball is spotted — that shot is not a win.`;
  }

  if (threeFoulWarnNow) {
    foulTip = `${foulTip} Warning: two consecutive fouls — a third loses the game.`;
  }
  // CSI §3-4: do not append a push-out tip after break fouls (BIH only).
  void allowPushOutAfterBreakFoul;

  const isBreakFoul = String(foulCode || '').startsWith('break_');
  if (threeFoulLoss) {
    return {
      foulReason: 'Third foul in a row',
      foulTip: `That is three fouls in a row. ${fouledName} loses the game. ${incomingName} wins the game.`,
      tipId: 'three-foul',
      headline: 'Three fouls',
      splashPrimary: 'Three fouls',
      handLine: `${incomingName} wins the game`
    };
  }
  return {
    foulReason,
    foulTip,
    tipId: threeFoulLoss
      ? 'three-foul'
      : (threeFoulWarnNow ? 'three-foul-warning' : `foul-${foulCode}`),
    headline: threeFoulLoss
      ? 'Three fouls'
      : (threeFoulWarnNow ? 'Two-foul warning' : (isBreakFoul ? 'Break foul' : 'Foul')),
    splashPrimary: isBreakFoul
      ? 'Break foul'
      : ((foulCode === 'wrong_ball_first' || foulCode === 'break_wrong_ball_first') && !isEight
        ? foulReason
        : shortLabel(foulCode, { isEight, isOnePocket })),
    // Banner shows foulReason — handLine. Name fouler + incoming so OP doesn't
    // look like the incoming seat committed the foul ("X's shot" after the reason).
    handLine: isOnePocket
      ? (foulCode === 'scratch'
        ? `${fouledName} fouled · ${incomingName} — kitchen ball in hand`
        : `${fouledName} fouled · ${incomingName} to shoot`)
      : `${incomingName} has ball in hand`
  };
}

/**
 * Straight Pool-specific foul instructions (CSI §6).
 */
function buildStraightPoolFoulInstruction({ foulCode, fouledName, incomingName, threeFoulWarnNow = false }) {
  const warn = threeFoulWarnNow
    ? ` Warning: two consecutive fouls — a third costs an extra 15 points.`
    : '';
  if (foulCode === 'opening_break_violation') {
    return {
      foulReason: 'No called ball pocketed, and cue + two object balls did not all hit a cushion (−2)',
      foulTip: `Opening break foul (−2). Need either a called ball in a called pocket, or after cue–object contact the cue and at least two object balls each hit a cushion. ${incomingName} may accept the table or require a full re-rack and a new opening break. Does not count as a successive foul.`,
      tipId: 'sp-opening-break-violation',
      headline: 'Opening break foul',
      splashPrimary: 'Opening break foul',
      handLine: `${incomingName} chooses`
    };
  }
  if (foulCode === 'deliberate_foul') {
    return {
      foulReason: 'Deliberate foul',
      foulTip: `Deliberate foul (−16, CSI 6-17). ${incomingName} may accept table, take kitchen BIH, or require a re-rack. Does not count toward successive fouls.`,
      tipId: 'sp-deliberate-foul',
      headline: 'Deliberate foul',
      splashPrimary: 'Deliberate foul',
      handLine: `${incomingName} chooses`
    };
  }
  if (foulCode === 'scratch') {
    return {
      foulReason: 'Scratch (−1)',
      foulTip: `Scratch (−1, CSI 6-15). ${incomingName} has ball in hand behind the head string.${warn}`,
      tipId: 'sp-scratch',
      headline: 'Scratch',
      splashPrimary: 'Scratch',
      handLine: `${incomingName} — kitchen ball in hand`
    };
  }
  // Generic straight pool foul (−1). CSI 6-13: cue in position unless scratch/jump/deliberate/3rd successive.
  const reasonMap = {
    no_contact: 'No ball contact',
    no_rail_contact: 'No rail after contact',
    wrong_ball_first: 'Wrong ball hit',
    break_cushion_first: 'Cue hit rail before rack'
  };
  const reason = reasonMap[foulCode] || 'Foul';
  return {
    foulReason: `${reason} (−1)`,
    foulTip: `${reason} (−1, CSI 6-13). ${incomingName} accepts the cue ball in position.${warn}`,
    tipId: `sp-foul-${foulCode}`,
    headline: 'Foul',
    splashPrimary: reason,
    handLine: `${incomingName}'s shot — table in position`
  };
}

function shortLabel(foulType, { isEight = false, isOnePocket = false } = {}) {
  switch (foulType) {
    case 'scratch':
      return 'Scratch';
    case 'break_insufficient_cushions':
      return isOnePocket ? 'Illegal break' : 'Break — need pocket or 4 rails';
    case 'break_cushion_first':
      return isEight ? 'Cue hit rail before rack' : 'Cue hit rail before the 1';
    case 'break_wrong_ball_first':
    case 'wrong_ball_first':
      return isEight ? 'Wrong ball first' : 'Must hit lowest first';
    // Note: splash uses buildFoulInstruction.foulReason when available (includes ball #s).
    case 'no_contact':
      return 'No contact';
    case 'no_rail_contact':
      return 'No rail after contact';
    default:
      return 'Foul';
  }
}
