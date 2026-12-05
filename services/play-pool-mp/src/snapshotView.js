/**
 * Lean room/session views for WS clients (no full authority dump).
 */

export function leanTableFromRaw(table) {
  if (!table || typeof table !== 'object') return null;
  const cue = table.cueBall || null;
  const balls = Array.isArray(table.balls)
    ? table.balls.map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      pocketed: Boolean(b.pocketed),
      visible: b.visible !== false
    }))
    : [];
  return {
    cueBall: cue
      ? {
        x: cue.x,
        y: cue.y,
        visible: cue.visible !== false,
        pocketed: Boolean(cue.pocketed),
        // Needed so clients can mirror kitchen vs anywhere BIH after fouls.
        ballInHand: Boolean(cue.ballInHand),
        region: cue.region || null,
        placementCommitted: Boolean(cue.placementCommitted)
      }
      : null,
    balls
  };
}

export function leanResolvedStrike(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const strike = raw.strike && typeof raw.strike === 'object' ? raw.strike : raw;
  return {
    shotId: raw.shotId || null,
    seedRef: raw.seedRef || null,
    policyProfile: raw.policyProfile || null,
    vx: Number(strike.vx) || 0,
    vy: Number(strike.vy) || 0,
    spinX: Number(strike.spinX) || 0,
    spinY: Number(strike.spinY) || 0,
    resolvedAngle: strike.resolvedAngle ?? null,
    resolvedPower: strike.resolvedPower ?? null,
    spinFollow: strike.spinFollow ?? strike.follow ?? null,
    spinSide: strike.spinSide ?? strike.side ?? null,
    english: strike.english ?? null,
    intent: raw.intent && typeof raw.intent === 'object'
      ? {
        angle: raw.intent.angle,
        power: raw.intent.power,
        timingOffset: raw.intent.timingOffset,
        strikeKind: raw.intent.strikeKind || null
      }
      : null
  };
}

export function leanSessionSnapshot(session) {
  if (!session || typeof session.getSnapshot !== 'function') return null;
  const snap = session.getSnapshot();
  const rules = snap.rules || {};
  return {
    sessionId: snap.sessionId,
    lifecycle: snap.lifecycle,
    stateVersion: snap.stateVersion,
    discipline: snap.discipline,
    matchFormat: snap.matchFormat,
    match: snap.match
      ? {
        matchId: snap.match.matchId,
        gameIndex: snap.match.gameIndex,
        wins: snap.match.wins,
        complete: snap.match.complete,
        lastBreaker: snap.match.lastBreaker,
        lastWinner: snap.match.lastWinner ?? null,
        winner: snap.match.winner ?? null
      }
      : null,
    shooter: rules.shooter ?? null,
    phase: rules.phase ?? null,
    pendingDecision: snap.pendingDecision
      ? {
        id: snap.pendingDecision.id,
        kind: snap.pendingDecision.kind,
        toPlayer: snap.pendingDecision.toPlayer,
        options: snap.pendingDecision.options
      }
      : null,
    ballInHand: snap.ballInHand
      || rules.ballInHand
      || (snap.table?.cueBall?.ballInHand
        ? { region: snap.table.cueBall.region || 'anywhere' }
        : null),
    pushOutAvailable: Boolean(rules.pushOut?.available),
    scores: rules.scores || snap.match?.wins || null,
    // 9/10-Ball + Straight Pool three-foul HUD (same field offline gameplay projection uses).
    consecutiveFouls: rules.consecutiveFouls
      ? {
        1: Number(rules.consecutiveFouls[1]) || 0,
        2: Number(rules.consecutiveFouls[2]) || 0
      }
      : null,
    // One Pocket: both seats need targets after choose-pocket resolves.
    onePocket: rules.onePocket
      ? {
        targets: {
          1: rules.onePocket.targets?.[1] ?? null,
          2: rules.onePocket.targets?.[2] ?? null
        },
        owed: {
          1: Number(rules.onePocket.owed?.[1]) || 0,
          2: Number(rules.onePocket.owed?.[2]) || 0
        },
        scoredIds: {
          1: [...(rules.onePocket.scoredIds?.[1] || [])],
          2: [...(rules.onePocket.scoredIds?.[2] || [])]
        },
        heldIllegalIds: Array.isArray(rules.onePocket.heldIllegalIds)
          ? [...rules.onePocket.heldIllegalIds]
          : [],
        inningScored: Boolean(rules.onePocket.inningScored)
      }
      : null,
    lastResolvedStrike: leanResolvedStrike(snap.lastResolvedStrike)
  };
}

export function leanTableBalls(session) {
  if (!session || typeof session.getSnapshot !== 'function') return null;
  return leanTableFromRaw(session.getSnapshot().table);
}
