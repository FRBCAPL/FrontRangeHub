/**
 * Straight Pool (14.1 Continuous) — Phase 7.
 * CSI Official Rules §6 + applicable General Rules.
 * See architecture/CSI_14_1_RULES_REF.md.
 */
import { createInitialRulesState, DECISION_KINDS, FOUL_CODES } from './contracts.js';
import {
  classifyFoul,
  foulInputFromPhysical
} from './common/fouls.js';
import { calledShotMade } from './common/callShot.js';
import {
  foul,
  warning,
  switchShooter,
  continueShooter,
  ballInHand,
  spotBalls,
  scoreDelta,
  rackWin,
  rulesEvent,
  setConsecutiveFouls,
  setThreeFoulWarned,
  patchState,
  requestDecision,
  rerack
} from './outcome.js';
import {
  STRAIGHT_POOL_RULES_VERSION,
  DEFAULT_POINTS_TO_WIN,
  emptyStraightBag,
  cloneStraightBag,
  normalizePointsToWin,
  meetsOpeningBreakRequirement,
  calledBallLegallyPocketed,
  legalStrokePoints,
  hasReachedPointsToWin,
  updateHighRun
} from './straightPoolLogic.js';
import { getGameRules, GAME_STRAIGHT } from '../gameRules.js';

const cfg = getGameRules(GAME_STRAIGHT);

export { STRAIGHT_POOL_RULES_VERSION, DEFAULT_POINTS_TO_WIN };

/** Opponent options after opening break violation (CSI 6-4 / 6-6). */
export const OPENING_BREAK_VIOLATION_OPTIONS = Object.freeze([
  'accept-table',
  'require-rerack'
]);

/** Opponent options after deliberate foul (CSI 6-17). */
export const DELIBERATE_FOUL_OPTIONS = Object.freeze([
  'accept-table',
  'kitchen-bih',
  'require-rerack'
]);

function opponentOf(shooter) {
  return shooter === 1 ? 2 : 1;
}

function pocketedFacts(physical) {
  if (Array.isArray(physical.pocketed) && physical.pocketed.length) {
    return physical.pocketed.filter((p) => typeof p.id === 'number');
  }
  const balls = physical.table?.balls || [];
  return balls
    .filter((b) => b.pocketed && !b.wasPocketedBeforeShot && typeof b.id === 'number')
    .map((b) => ({ id: b.id, pocketId: b.pocketedPocket || null }));
}

function cueRailAfterContact(physical) {
  if (physical.cueRailAfterContact != null) return Boolean(physical.cueRailAfterContact);
  return (physical.events || []).some(
    (e) => e.type === 'cushion' && (e.ballId === 'cue' || e.ballId === 'cueball')
  );
}

/**
 * Standard play foul for 14.1 (not opening-break-specific).
 * All object balls legal; no rotation wrong-ball / 4-cushion break rule.
 */
function classifyStraightFoul(state, physical, ctx) {
  const input = foulInputFromPhysical(physical, {
    ...ctx,
    disciplineFamily: 'straightpool',
    isBreakShot: false,
    lowestIdAtStrokeStart: null,
    legalObjectIdsAtStrokeStart: cfg.ballIds
  }, { phase: 'play', balls: physical.table?.balls || [] });
  // Force play-phase classification (opening break handled separately).
  input.phase = 'play';
  return classifyFoul(input);
}

function bumpSuccessive(state, shooter) {
  const before = state.consecutiveFouls?.[shooter] || 0;
  const warned = Boolean(state.threeFoulWarned?.[shooter]);
  const consecutive = before + 1;
  // CSI 1-22 + 6-18: warn on two; enhanced penalty on three (not game-loss).
  const warnNow = consecutive === 2 && !warned;
  const third = consecutive >= 3;
  return {
    consecutive: third ? 0 : consecutive,
    warnedAfter: warned || warnNow,
    warnNow,
    third
  };
}

function clearSuccessive(state, shooter) {
  return {
    consecutiveFouls: {
      1: state.consecutiveFouls?.[1] || 0,
      2: state.consecutiveFouls?.[2] || 0,
      [shooter]: 0
    },
    threeFoulWarned: {
      1: state.threeFoulWarned?.[1] || false,
      2: state.threeFoulWarned?.[2] || false,
      [shooter]: false
    }
  };
}

/**
 * @param {object} [partial]
 */
export function createInitialStraightPoolState(partial = {}) {
  const pointsToWin = normalizePointsToWin(
    partial.straight?.pointsToWin ?? partial.pointsToWin ?? DEFAULT_POINTS_TO_WIN
  );
  return createInitialRulesState(GAME_STRAIGHT, {
    rulesetVersion: STRAIGHT_POOL_RULES_VERSION,
    phase: 'break',
    shooter: partial.shooter ?? 1,
    scores: { 1: 0, 2: 0, ...(partial.scores || {}) },
    consecutiveFouls: { 1: 0, 2: 0, ...(partial.consecutiveFouls || {}) },
    threeFoulWarned: { 1: false, 2: false, ...(partial.threeFoulWarned || {}) },
    call: partial.call ?? { ballId: null, pocketId: null },
    straight: emptyStraightBag({
      pointsToWin,
      openingBreakPending: true,
      requiresOpeningBreak: true,
      physicalRackIndex: 1,
      ...(partial.straight || {})
    }),
    ...partial
  });
}

/**
 * @param {import('./contracts.js').RulesState} state
 * @param {import('./contracts.js').PhysicalShotResult} physical
 * @param {object} ctx
 */
export function evaluateStraightPoolShot(state, physical, ctx = {}) {
  const shooter = state.shooter;
  const incoming = opponentOf(shooter);
  const bag = cloneStraightBag(state.straight || emptyStraightBag());
  const call = ctx.call || state.call || { ballId: null, pocketId: null };
  const safetyCalled = Boolean(ctx.safetyCalled || bag.safetyCalled || call?.safety);
  const deliberate = Boolean(ctx.deliberateFoul || ctx.playerDecision?.deliberateFoul);
  const pocketed = pocketedFacts(physical);
  const pocketedIds = pocketed.map((p) => p.id);
  // Flag-driven only. Do not key off phase==='break' — a sticky break phase after a
  // legal make would re-enter opening rules / kitchen messaging incorrectly.
  const needsOpening = Boolean(bag.openingBreakPending || bag.requiresOpeningBreak);

  const calledOk = calledBallLegallyPocketed({ call, pocketed })
    || calledShotMade(call, (physical.table?.balls || []).map((b) => ({
      ...b,
      pocketedPocket: b.pocketedPocket || pocketed.find((p) => p.id === b.id)?.pocketId
    })));

  const openingOk = meetsOpeningBreakRequirement({
    contactMade: physical.contactMade,
    cueRailAfterContact: cueRailAfterContact(physical),
    objectCushionIds: physical.objectCushionIds || [],
    calledBallPocketed: calledOk
  });

  const standardFoul = deliberate
    ? FOUL_CODES.DELIBERATE
    : classifyStraightFoul(state, physical, ctx);
  const scratched = Boolean(physical.cueScratched) || standardFoul === FOUL_CODES.SCRATCH;

  // ——— Opening break paths (CSI 6-3 … 6-6) ———
  if (needsOpening) {
    return evaluateOpeningBreak({
      state,
      bag,
      shooter,
      incoming,
      openingOk,
      standardFoul,
      scratched,
      pocketedIds,
      deliberate,
      call,
      safetyCalled,
      pocketed
    });
  }

  // ——— Deliberate foul during play (CSI 6-17) ———
  if (deliberate) {
    return evaluateDeliberateFoul({
      state, bag, shooter, incoming, pocketedIds, scratched
    });
  }

  // ——— Safety (CSI 6-11) ———
  if (safetyCalled) {
    return evaluateSafety({
      state, bag, shooter, incoming, standardFoul, scratched, pocketedIds, physical, ctx
    });
  }

  // ——— Standard foul (CSI 6-13…6-16, 6-18) ———
  if (standardFoul) {
    return evaluatePlayFoul({
      state, bag, shooter, incoming, standardFoul, scratched, pocketedIds
    });
  }

  // ——— Legal scoring stroke (CSI 6-7, 6-10, 6-12) ———
  return evaluateLegalStroke({
    state, bag, shooter, incoming, call, pocketed, pocketedIds, physical
  });
}

function evaluateOpeningBreak({
  state, bag, shooter, incoming, openingOk, standardFoul, scratched, pocketedIds, deliberate, call, pocketed
}) {
  const outcomes = [];

  if (deliberate) {
    // Treat as deliberate on opening: still use 6-17 totals; opening violation separate if also failed.
    return evaluateDeliberateFoul({
      state, bag, shooter, incoming, pocketedIds, scratched, forceOpeningRerackOption: true
    });
  }

  // CSI 6-6: foul + failed requirement → −2 as violation only (not successive).
  if (!openingOk && standardFoul) {
    outcomes.push(foul(FOUL_CODES.OPENING_BREAK_VIOLATION, shooter, 'opening-break-violation-with-foul'));
    outcomes.push(scoreDelta(shooter, -2, 'csi-6-6'));
    if (pocketedIds.length) outcomes.push(spotBalls(pocketedIds, 'opening-violation'));
    const nextBag = cloneStraightBag(bag);
    nextBag.currentRun = 0;
    nextBag.safetyCalled = false;
    outcomes.push(patchState({
      straight: nextBag,
      phase: 'break',
      call: { ballId: null, pocketId: null }
    }));
    outcomes.push(requestDecision({
      kind: DECISION_KINDS.OPENING_BREAK_VIOLATION,
      toPlayer: incoming,
      options: [...OPENING_BREAK_VIOLATION_OPTIONS],
      payload: {
        withFoul: true,
        kitchenOnAccept: true,
        reason: 'csi-6-6'
      },
      state
    }));
    return outcomes;
  }

  // CSI 6-4: violation only (−2, not successive).
  if (!openingOk) {
    outcomes.push(foul(FOUL_CODES.OPENING_BREAK_VIOLATION, shooter, 'opening-break-violation'));
    outcomes.push(scoreDelta(shooter, -2, 'csi-6-4'));
    if (pocketedIds.length) outcomes.push(spotBalls(pocketedIds, 'opening-violation'));
    const nextBag = cloneStraightBag(bag);
    nextBag.currentRun = 0;
    outcomes.push(patchState({
      straight: nextBag,
      phase: 'break',
      call: { ballId: null, pocketId: null }
    }));
    outcomes.push(requestDecision({
      kind: DECISION_KINDS.OPENING_BREAK_VIOLATION,
      toPlayer: incoming,
      options: [...OPENING_BREAK_VIOLATION_OPTIONS],
      payload: { withFoul: false, kitchenOnAccept: false, reason: 'csi-6-4' },
      state
    }));
    return outcomes;
  }

  // Legal opening requirement met.
  const nextBag = cloneStraightBag(bag);
  nextBag.openingBreakPending = false;
  nextBag.requiresOpeningBreak = false;

  if (standardFoul) {
    // CSI 6-5: −1, successive, spot pocketed; scratch → kitchen.
    const prog = bumpSuccessive(state, shooter);
    outcomes.push(foul(standardFoul, shooter, 'opening-break-foul'));
    outcomes.push(scoreDelta(shooter, -1, 'csi-6-5'));
    if (pocketedIds.length) outcomes.push(spotBalls(pocketedIds, 'foul-pocket'));
    outcomes.push(setConsecutiveFouls({
      ...(state.consecutiveFouls || { 1: 0, 2: 0 }),
      [shooter]: prog.consecutive
    }));
    if (prog.warnNow) {
      outcomes.push(warning('three-foul-warning', shooter, 'on-two-fouls'));
      outcomes.push(setThreeFoulWarned({
        ...(state.threeFoulWarned || { 1: false, 2: false }),
        [shooter]: true
      }));
    }
    nextBag.currentRun = 0;
    outcomes.push(patchState({
      straight: nextBag,
      phase: 'play',
      call: { ballId: null, pocketId: null }
    }));
    if (scratched) outcomes.push(ballInHand(incoming, 'kitchen'));
    outcomes.push(switchShooter(incoming));
    return outcomes;
  }

  // Legal opening requirement met — score only if called ball pocketed (CSI 6-12).
  return finalizeLegalAfterOpening({
    state,
    bag: nextBag,
    shooter,
    incoming,
    pocketedIds,
    call: call || state.call || { ballId: null, pocketId: null },
    pocketed: pocketed || pocketedIds.map((id) => ({ id, pocketId: null })),
    outcomes,
    physicalBalls: null
  });
}

function finalizeLegalAfterOpening({
  state, bag, shooter, incoming, pocketedIds, call, pocketed, outcomes
}) {
  const calledOk = calledBallLegallyPocketed({ call, pocketed });
  let points = 0;
  let scoredIds = [];
  if (calledOk) {
    points = pocketedIds.length;
    scoredIds = [...pocketedIds];
  } else if (pocketedIds.length) {
    // Pocketed without successful called ball → illegally pocketed (spot), inning ends.
    outcomes.push(spotBalls(pocketedIds, 'illegal-pocket-opening'));
    const cleared = clearSuccessive(state, shooter);
    bag.currentRun = 0;
    bag.scorelessInnings = (bag.scorelessInnings || 0) + 1;
    outcomes.push(setConsecutiveFouls(cleared.consecutiveFouls));
    outcomes.push(setThreeFoulWarned(cleared.threeFoulWarned));
    outcomes.push(patchState({
      straight: bag,
      phase: 'play',
      call: { ballId: null, pocketId: null }
    }));
    outcomes.push(switchShooter(incoming));
    return outcomes;
  }

  const cleared = clearSuccessive(state, shooter);
  outcomes.push(setConsecutiveFouls(cleared.consecutiveFouls));
  outcomes.push(setThreeFoulWarned(cleared.threeFoulWarned));

  if (points > 0) {
    outcomes.push(scoreDelta(shooter, points, 'legal-pocket'));
    bag.rackTally[shooter] = (bag.rackTally[shooter] || 0) + points;
    bag.currentRun = (bag.currentRun || 0) + points;
    bag.highRun = updateHighRun(bag.highRun, shooter, bag.currentRun);
    bag.pocketedAwaitingRerack = [...(bag.pocketedAwaitingRerack || []), ...scoredIds];
    bag.scorelessInnings = 0;
  } else {
    bag.currentRun = 0;
    bag.scorelessInnings = (bag.scorelessInnings || 0) + 1;
  }

  const projected = {
    1: (state.scores?.[1] || 0) + (shooter === 1 ? points : 0),
    2: (state.scores?.[2] || 0) + (shooter === 2 ? points : 0)
  };
  const winner = hasReachedPointsToWin(projected, bag.pointsToWin);

  outcomes.push(patchState({
    straight: bag,
    phase: 'play',
    call: { ballId: null, pocketId: null }
  }));

  if (winner) {
    outcomes.push(rackWin(winner, 'points-to-win'));
    return outcomes;
  }

  if (points > 0) {
    const liveLeft = Math.max(0, 15 - (bag.pocketedAwaitingRerack?.length || 0));
    if (liveLeft <= 1) {
      outcomes.push(continueShooter());
      return appendSubsequentRackHint(outcomes, bag, shooter);
    }
    outcomes.push(continueShooter());
    return outcomes;
  }

  outcomes.push(switchShooter(incoming));
  return outcomes;
}

function appendSubsequentRackHint(outcomes, bag, shooter) {
  // CSI 6-8 / 6-12: physical rerack; rack tally already in running score — reset rack bookkeeping.
  const nextBag = cloneStraightBag(bag);
  nextBag.rackTally = { 1: 0, 2: 0 };
  nextBag.pocketedAwaitingRerack = [];
  nextBag.physicalRackIndex = (nextBag.physicalRackIndex || 1) + 1;
  outcomes.push(patchState({ straight: nextBag }));
  outcomes.push(rerack('subsequent-14'));
  outcomes.push(rulesEvent({
    type: 'straight-subsequent-rack',
    shooter,
    physicalRackIndex: nextBag.physicalRackIndex
  }));
  return outcomes;
}

function evaluateSafety({
  state, bag, shooter, incoming, standardFoul, scratched, pocketedIds
}) {
  const outcomes = [];
  const nextBag = cloneStraightBag(bag);
  nextBag.safetyCalled = false;
  nextBag.currentRun = 0;

  if (standardFoul) {
    return evaluatePlayFoul({
      state,
      bag: nextBag,
      shooter,
      incoming,
      standardFoul,
      scratched,
      pocketedIds,
      safetyNote: true
    });
  }

  // Legal safety: spot any pocketed (illegal), end inning, clear successive.
  if (pocketedIds.length) {
    outcomes.push(spotBalls(pocketedIds, 'safety-pocket'));
  }
  const cleared = clearSuccessive(state, shooter);
  outcomes.push(setConsecutiveFouls(cleared.consecutiveFouls));
  outcomes.push(setThreeFoulWarned(cleared.threeFoulWarned));
  nextBag.scorelessInnings = (nextBag.scorelessInnings || 0) + 1;
  outcomes.push(patchState({
    straight: nextBag,
    phase: 'play',
    call: { ballId: null, pocketId: null }
  }));
  outcomes.push(rulesEvent({ type: 'safety', player: shooter }));
  outcomes.push(switchShooter(incoming));
  return outcomes;
}

function evaluatePlayFoul({
  state, bag, shooter, incoming, standardFoul, scratched, pocketedIds
}) {
  const outcomes = [];
  const nextBag = cloneStraightBag(bag);
  nextBag.currentRun = 0;
  nextBag.safetyCalled = false;

  const prog = bumpSuccessive(state, shooter);

  if (prog.third) {
    // CSI 6-18: foul penalty + additional −15; full 15-ball rerack; opening break required.
    const foulPts = -1;
    outcomes.push(foul(standardFoul, shooter, 'third-successive-foul'));
    outcomes.push(scoreDelta(shooter, foulPts - 15, 'csi-6-18'));
    if (pocketedIds.length) outcomes.push(spotBalls(pocketedIds, 'foul-pocket'));
    // Rack tallies fold into running score already via score deltas; reset rack tally.
    nextBag.rackTally = { 1: 0, 2: 0 };
    nextBag.pocketedAwaitingRerack = [];
    nextBag.requiresOpeningBreak = true;
    nextBag.openingBreakPending = true;
    nextBag.physicalRackIndex = (nextBag.physicalRackIndex || 1) + 1;
    outcomes.push(setConsecutiveFouls({
      ...(state.consecutiveFouls || { 1: 0, 2: 0 }),
      [shooter]: 0
    }));
    outcomes.push(setThreeFoulWarned({
      ...(state.threeFoulWarned || { 1: false, 2: false }),
      [shooter]: false
    }));
    outcomes.push(patchState({
      straight: nextBag,
      phase: 'break',
      call: { ballId: null, pocketId: null }
    }));
    outcomes.push(rerack('three-successive-fouls'));
    outcomes.push(rulesEvent({ type: 'three-successive-fouls', player: shooter }));
    // Fouling player must re-break (CSI 6-18-b).
    outcomes.push(switchShooter(shooter));
    return outcomes;
  }

  outcomes.push(foul(standardFoul, shooter, 'standard-foul'));
  outcomes.push(scoreDelta(shooter, -1, 'csi-6-13'));
  if (pocketedIds.length) outcomes.push(spotBalls(pocketedIds, 'foul-pocket'));
  outcomes.push(setConsecutiveFouls({
    ...(state.consecutiveFouls || { 1: 0, 2: 0 }),
    [shooter]: prog.consecutive
  }));
  if (prog.warnNow) {
    outcomes.push(warning('three-foul-warning', shooter, 'on-two-fouls'));
    outcomes.push(setThreeFoulWarned({
      ...(state.threeFoulWarned || { 1: false, 2: false }),
      [shooter]: true
    }));
  }
  nextBag.scorelessInnings = (nextBag.scorelessInnings || 0) + 1;
  outcomes.push(patchState({
    straight: nextBag,
    phase: 'play',
    call: { ballId: null, pocketId: null }
  }));
  if (scratched || standardFoul === FOUL_CODES.SCRATCH) {
    outcomes.push(ballInHand(incoming, 'kitchen'));
  }
  outcomes.push(switchShooter(incoming));
  return outcomes;
}

function evaluateDeliberateFoul({
  state, bag, shooter, incoming, pocketedIds
}) {
  const outcomes = [];
  const nextBag = cloneStraightBag(bag);
  nextBag.currentRun = 0;
  // CSI 6-17-2: does not count as successive foul, nor reset the count.
  outcomes.push(foul(FOUL_CODES.DELIBERATE, shooter, 'deliberate-foul'));
  outcomes.push(scoreDelta(shooter, -16, 'csi-6-17'));
  if (pocketedIds.length) outcomes.push(spotBalls(pocketedIds, 'deliberate-foul'));
  outcomes.push(patchState({
    straight: nextBag,
    phase: bag.requiresOpeningBreak ? 'break' : 'play',
    call: { ballId: null, pocketId: null }
  }));
  outcomes.push(requestDecision({
    kind: DECISION_KINDS.DELIBERATE_FOUL_CHOICE,
    toPlayer: incoming,
    options: [...DELIBERATE_FOUL_OPTIONS],
    payload: { reason: 'csi-6-17' },
    state
  }));
  return outcomes;
}

function evaluateLegalStroke({
  state, bag, shooter, incoming, call, pocketed, pocketedIds, physical
}) {
  const outcomes = [];
  const nextBag = cloneStraightBag(bag);
  const calledOk = calledBallLegallyPocketed({ call, pocketed });

  if (!calledOk) {
    // Miss / illegal pockets: spot any object pocketed (CSI 6-10), end inning.
    if (pocketedIds.length) {
      outcomes.push(spotBalls(pocketedIds, 'illegal-or-uncalled-pocket'));
    }
    const cleared = clearSuccessive(state, shooter);
    outcomes.push(setConsecutiveFouls(cleared.consecutiveFouls));
    outcomes.push(setThreeFoulWarned(cleared.threeFoulWarned));
    nextBag.currentRun = 0;
    nextBag.scorelessInnings = (nextBag.scorelessInnings || 0) + 1;
    nextBag.safetyCalled = false;
    outcomes.push(patchState({
      straight: nextBag,
      phase: 'play',
      call: { ballId: null, pocketId: null }
    }));
    outcomes.push(switchShooter(incoming));
    return maybeStalemate(outcomes, nextBag, state);
  }

  const points = pocketedIds.length;
  const cleared = clearSuccessive(state, shooter);
  outcomes.push(setConsecutiveFouls(cleared.consecutiveFouls));
  outcomes.push(setThreeFoulWarned(cleared.threeFoulWarned));
  outcomes.push(scoreDelta(shooter, points, 'legal-pocket'));
  nextBag.rackTally[shooter] = (nextBag.rackTally[shooter] || 0) + points;
  nextBag.currentRun = (nextBag.currentRun || 0) + points;
  nextBag.highRun = updateHighRun(nextBag.highRun, shooter, nextBag.currentRun);
  nextBag.pocketedAwaitingRerack = [
    ...new Set([...(nextBag.pocketedAwaitingRerack || []), ...pocketedIds])
  ];
  nextBag.scorelessInnings = 0;
  nextBag.safetyCalled = false;
  nextBag.stalemateAnnounced = false;

  const projected = {
    1: (state.scores?.[1] || 0) + (shooter === 1 ? points : 0),
    2: (state.scores?.[2] || 0) + (shooter === 2 ? points : 0)
  };
  const winner = hasReachedPointsToWin(projected, nextBag.pointsToWin);

  outcomes.push(patchState({
    straight: nextBag,
    phase: 'play',
    call: { ballId: null, pocketId: null }
  }));

  if (winner) {
    outcomes.push(rackWin(winner, 'points-to-win'));
    return outcomes;
  }

  // CSI 6-8 / 6-12: use scored-and-awaiting tally, not physical.table.balls length.
  // Sparse / incomplete physical ball lists falsely triggered subsequent-14 + kitchen BIH
  // (Fig 6-2) after ordinary makes — looking like a scratch when it was not.
  const awaitingCount = (nextBag.pocketedAwaitingRerack || []).length;
  const liveLeft = Math.max(0, 15 - awaitingCount);
  if (liveLeft <= 1) {
    return appendSubsequentRackHint([
      ...outcomes,
      continueShooter()
    ], nextBag, shooter);
  }

  outcomes.push(continueShooter());
  return outcomes;
}

function maybeStalemate(outcomes, bag, state) {
  // Practical CSI 6-21: after announce threshold, keep playing; after hard threshold, auto re-break.
  const SOFT = 6; // ~3 innings each
  const HARD = 12;
  if ((bag.scorelessInnings || 0) >= HARD) {
    bag.rackTally = { 1: 0, 2: 0 };
    bag.pocketedAwaitingRerack = [];
    bag.requiresOpeningBreak = true;
    bag.openingBreakPending = true;
    bag.scorelessInnings = 0;
    bag.stalemateAnnounced = false;
    bag.physicalRackIndex = (bag.physicalRackIndex || 1) + 1;
    outcomes.push(rulesEvent({ type: 'stalemate', reason: 'csi-6-21-heuristic' }));
    outcomes.push(patchState({ straight: bag, phase: 'break' }));
    outcomes.push(rerack('stalemate'));
    // Lag omitted digitally — original breaker of game keeps break (document limitation).
    return outcomes;
  }
  if ((bag.scorelessInnings || 0) >= SOFT && !bag.stalemateAnnounced) {
    bag.stalemateAnnounced = true;
    outcomes.push(warning('stalemate-watch', state.shooter, 'no-scoring-progress'));
    outcomes.push(patchState({ straight: bag }));
  }
  return outcomes;
}

/**
 * @param {import('./contracts.js').RulesState} state
 * @param {object} decision
 */
export function applyStraightPoolDecision(state, decision) {
  const kind = decision?.kind;
  const choice = decision?.choice || decision?.option;
  const shooter = state.shooter;
  const incoming = opponentOf(shooter);
  const bag = cloneStraightBag(state.straight || emptyStraightBag());
  const outcomes = [];

  if (kind === DECISION_KINDS.OPENING_BREAK_VIOLATION) {
    const payload = decision.payload || state.pendingDecision?.payload || {};
    if (choice === 'require-rerack') {
      bag.openingBreakPending = true;
      bag.requiresOpeningBreak = true;
      bag.currentRun = 0;
      outcomes.push(patchState({ straight: bag, phase: 'break' }));
      outcomes.push(rerack('opening-break-violation'));
      // Original breaker repeats (CSI 6-4).
      outcomes.push(switchShooter(shooter));
      return outcomes;
    }
    // accept-table
    bag.openingBreakPending = false;
    bag.requiresOpeningBreak = false;
    bag.currentRun = 0;
    outcomes.push(patchState({ straight: bag, phase: 'play' }));
    if (payload.kitchenOnAccept) {
      outcomes.push(ballInHand(incoming, 'kitchen'));
    }
    outcomes.push(switchShooter(incoming));
    return outcomes;
  }

  if (kind === DECISION_KINDS.DELIBERATE_FOUL_CHOICE) {
    if (choice === 'require-rerack') {
      bag.openingBreakPending = true;
      bag.requiresOpeningBreak = true;
      bag.rackTally = { 1: 0, 2: 0 };
      bag.pocketedAwaitingRerack = [];
      outcomes.push(patchState({ straight: bag, phase: 'break' }));
      outcomes.push(rerack('deliberate-foul'));
      outcomes.push(switchShooter(shooter));
      return outcomes;
    }
    if (choice === 'kitchen-bih') {
      outcomes.push(patchState({
        straight: bag,
        phase: bag.requiresOpeningBreak ? 'break' : 'play'
      }));
      outcomes.push(ballInHand(incoming, 'kitchen'));
      outcomes.push(switchShooter(incoming));
      return outcomes;
    }
    // accept-table
    outcomes.push(patchState({
      straight: bag,
      phase: bag.requiresOpeningBreak ? 'break' : 'play'
    }));
    outcomes.push(switchShooter(incoming));
    return outcomes;
  }

  return [{
    type: 'event',
    event: { type: 'unhandled-straight-decision', kind, choice }
  }];
}

const straightPoolRules = {
  id: GAME_STRAIGHT,
  rulesetVersion: STRAIGHT_POOL_RULES_VERSION,
  config: cfg,
  createInitialState: createInitialStraightPoolState,
  evaluateShot: evaluateStraightPoolShot,
  applyDecision: applyStraightPoolDecision
};

export default straightPoolRules;
