/**
 * One Pocket discipline rules — Phase 3D.
 * Helpers stay in onePocketLogic.js; this module orchestrates RulesOutcome[].
 *
 * Shipping behavior preserved (including known CSI discrepancies in RULES_COMPLIANCE).
 */
import { createInitialRulesState, DECISION_KINDS } from './contracts.js';
import {
  classifyFoul,
  foulInputFromPhysical
} from './common/fouls.js';
import { evaluateThreeFoulProgress, clearConsecutiveFoulsForPlayer } from './common/threeFoul.js';
import {
  foul,
  warning,
  switchShooter,
  continueShooter,
  ballInHand,
  spotBalls,
  scoreDelta,
  rackWin,
  gameLoss,
  rulesEvent,
  setConsecutiveFouls,
  setThreeFoulWarned,
  patchState,
  requestDecision
} from './outcome.js';
import {
  FOOT_POCKETS,
  FOOT_POCKET_TOP,
  FOOT_POCKET_BOTTOM,
  assignTargetPockets,
  classifyOnePocketPocketed,
  applyFoulBallPenalty,
  clearOwesAfterScoring,
  hasWonOnePocket,
  ONE_POCKET_RACE,
  pocketLabelShort,
  oppositeFootPocket,
  isFootPocket
} from '../onePocketLogic.js';
import { getGameRules, GAME_ONE_POCKET } from '../gameRules.js';

const cfg = getGameRules(GAME_ONE_POCKET);

function emptyBag(partial = {}) {
  return {
    targets: { 1: null, 2: null },
    owed: { 1: 0, 2: 0 },
    scoredIds: { 1: [], 2: [] },
    heldIllegalIds: [],
    inningScored: false,
    ...partial
  };
}

function cloneBag(bag) {
  return {
    targets: { 1: bag.targets?.[1] ?? null, 2: bag.targets?.[2] ?? null },
    owed: { 1: bag.owed?.[1] || 0, 2: bag.owed?.[2] || 0 },
    scoredIds: {
      1: [...(bag.scoredIds?.[1] || [])],
      2: [...(bag.scoredIds?.[2] || [])]
    },
    heldIllegalIds: [...(bag.heldIllegalIds || [])],
    inningScored: Boolean(bag.inningScored)
  };
}

/** CSI breaker chooses a foot pocket before the break. */
export function requestChoosePocketDecision(toPlayer, state, payload = {}) {
  return requestDecision({
    kind: DECISION_KINDS.CHOOSE_POCKET,
    toPlayer,
    options: [...FOOT_POCKETS],
    payload: { ...payload },
    state
  });
}

/**
 * Pure stroke settle mirroring host `applyOnePocketPocketed` (+ optional foul penalty).
 * @returns {{ bag, scores, spotIds: number[], continued: boolean, forShooterCount: number, forOpponentCount: number, scoreDeltas: object, oweDeltas: object }}
 */
export function settleOnePocketStroke({
  scores,
  bag,
  shooter,
  ballsPocketed,
  foul = false,
  scratchCue = false,
  applyFoulPenalty = false
}) {
  const nextBag = cloneBag(bag);
  let nextScores = { 1: scores[1] || 0, 2: scores[2] || 0 };
  const scoreDeltas = { 1: 0, 2: 0 };
  const oweDeltas = { 1: 0, 2: 0 };
  const spotIds = [];

  if (applyFoulPenalty) {
    const penalty = applyFoulBallPenalty(
      nextScores,
      nextBag.owed,
      nextBag.scoredIds,
      shooter
    );
    scoreDeltas[1] += (penalty.scores[1] || 0) - nextScores[1];
    scoreDeltas[2] += (penalty.scores[2] || 0) - nextScores[2];
    oweDeltas[1] += (penalty.owed[1] || 0) - nextBag.owed[1];
    oweDeltas[2] += (penalty.owed[2] || 0) - nextBag.owed[2];
    nextScores = penalty.scores;
    nextBag.owed = penalty.owed;
    nextBag.scoredIds = penalty.scoredIds;
    if (penalty.spottedId != null) spotIds.push(penalty.spottedId);
  }

  const classified = classifyOnePocketPocketed(
    ballsPocketed,
    nextBag.targets,
    shooter,
    { scratchCue }
  );

  if (foul) {
    classified.forShooter.forEach((ball) => spotIds.push(ball.id));
    if (!scratchCue) {
      const opp = shooter === 1 ? 2 : 1;
      classified.forOpponent.forEach((ball) => {
        nextScores[opp] += 1;
        scoreDeltas[opp] += 1;
        nextBag.scoredIds[opp].push(ball.id);
      });
    } else {
      classified.forOpponent.forEach((ball) => spotIds.push(ball.id));
    }
    classified.illegal.forEach((ball) => spotIds.push(ball.id));
    if (nextBag.inningScored) {
      const cleared = clearOwesAfterScoring(nextScores, nextBag.owed, nextBag.scoredIds, shooter);
      scoreDeltas[1] += (cleared.scores[1] || 0) - nextScores[1];
      scoreDeltas[2] += (cleared.scores[2] || 0) - nextScores[2];
      oweDeltas[1] += (cleared.owed[1] || 0) - nextBag.owed[1];
      oweDeltas[2] += (cleared.owed[2] || 0) - nextBag.owed[2];
      nextScores = cleared.scores;
      nextBag.owed = cleared.owed;
      nextBag.scoredIds = cleared.scoredIds;
      spotIds.push(...cleared.spotIds);
    }
    nextBag.inningScored = false;
  } else {
    classified.forShooter.forEach((ball) => {
      nextScores[shooter] += 1;
      scoreDeltas[shooter] += 1;
      nextBag.scoredIds[shooter].push(ball.id);
    });
    const opp = shooter === 1 ? 2 : 1;
    classified.forOpponent.forEach((ball) => {
      nextScores[opp] += 1;
      scoreDeltas[opp] += 1;
      nextBag.scoredIds[opp].push(ball.id);
    });
    classified.illegal.forEach((ball) => {
      if (!nextBag.heldIllegalIds.includes(ball.id)) {
        nextBag.heldIllegalIds.push(ball.id);
      }
    });
    if (classified.forShooter.length > 0) nextBag.inningScored = true;
  }

  const continued = !foul && classified.forShooter.length > 0;
  if (!continued) {
    spotIds.push(...nextBag.heldIllegalIds);
    nextBag.heldIllegalIds = [];
    if (!foul && nextBag.inningScored) {
      const cleared = clearOwesAfterScoring(nextScores, nextBag.owed, nextBag.scoredIds, shooter);
      scoreDeltas[1] += (cleared.scores[1] || 0) - nextScores[1];
      scoreDeltas[2] += (cleared.scores[2] || 0) - nextScores[2];
      oweDeltas[1] += (cleared.owed[1] || 0) - nextBag.owed[1];
      oweDeltas[2] += (cleared.owed[2] || 0) - nextBag.owed[2];
      nextScores = cleared.scores;
      nextBag.owed = cleared.owed;
      nextBag.scoredIds = cleared.scoredIds;
      spotIds.push(...cleared.spotIds);
    }
    nextBag.inningScored = false;
  }

  return {
    bag: nextBag,
    scores: nextScores,
    spotIds: [...new Set(spotIds)],
    continued,
    forShooterCount: classified.forShooter.length,
    forOpponentCount: classified.forOpponent.length,
    scoreDeltas,
    oweDeltas
  };
}

function appendScoreOutcomes(outcomes, scoreDeltas) {
  for (const p of [1, 2]) {
    if (scoreDeltas[p]) outcomes.push(scoreDelta(p, scoreDeltas[p], 'one-pocket'));
  }
}

function maybeWins(outcomes, scores, owed) {
  if (hasWonOnePocket(scores, owed, 1)) {
    outcomes.push(rackWin(1, 'one-pocket-race'));
    outcomes.push(rulesEvent({ type: 'one-pocket-win', winner: 1 }));
    return true;
  }
  if (hasWonOnePocket(scores, owed, 2)) {
    outcomes.push(rackWin(2, 'one-pocket-race'));
    outcomes.push(rulesEvent({ type: 'one-pocket-win', winner: 2 }));
    return true;
  }
  return false;
}

/**
 * @param {import('./contracts.js').RulesState} state
 * @param {import('./contracts.js').PhysicalShotResult} physical
 * @param {object} ctx
 */
export function evaluateOnePocketShot(state, physical, ctx = {}) {
  const shooter = state.shooter;
  const incoming = shooter === 1 ? 2 : 1;
  const bag = emptyBag(state.onePocket || {});
  const phase = ctx.isBreakShot || state.phase === 'break' ? 'break' : 'play';
  const balls = physical.table?.balls || [];
  const pocketedThisShot = balls.filter((b) => b.pocketed && !b.wasPocketedBeforeShot && b.id !== 'cue');
  const myPocket = bag.targets?.[shooter] || ctx.shooterTargetPocket || null;

  const foulInput = foulInputFromPhysical(physical, {
    ...ctx,
    disciplineFamily: 'onepocket',
    isBreakShot: phase === 'break',
    shooterTargetPocket: myPocket
  }, { phase, balls });
  const foulCode = classifyFoul(foulInput);

  if (foulCode) {
    return buildOnePocketFoul(state, {
      foulCode,
      shooter,
      incoming,
      phase,
      isBreakShot: phase === 'break',
      threeFoulRule: ctx.threeFoulRule !== false,
      pocketedThisShot,
      scratchCue: foulCode === 'scratch' || Boolean(physical.cueScratched)
    });
  }

  const settled = settleOnePocketStroke({
    scores: state.scores,
    bag,
    shooter,
    ballsPocketed: pocketedThisShot,
    foul: false,
    scratchCue: false
  });

  const cleared = clearConsecutiveFoulsForPlayer(state.consecutiveFouls, shooter);
  /** @type {object[]} */
  const outcomes = [
    setConsecutiveFouls(cleared),
    setThreeFoulWarned({ ...state.threeFoulWarned, [shooter]: false }),
    patchState({
      onePocket: settled.bag,
      ...(phase === 'break' ? { phase: 'play' } : {})
    })
  ];
  appendScoreOutcomes(outcomes, settled.scoreDeltas);
  if (settled.spotIds.length) {
    outcomes.push(spotBalls(settled.spotIds, 'one-pocket-illegal-or-owe'));
  }

  if (maybeWins(outcomes, settled.scores, settled.bag.owed)) {
    return outcomes;
  }

  if (settled.continued) {
    outcomes.push(continueShooter());
    outcomes.push(rulesEvent({
      type: phase === 'break' ? 'break-continue-one-pocket' : 'one-pocket-continue',
      shooter,
      score: settled.scores[shooter],
      race: ONE_POCKET_RACE
    }));
  } else {
    outcomes.push(switchShooter(incoming));
    outcomes.push(rulesEvent({
      type: phase === 'break' ? 'break-done-one-pocket' : 'miss-one-pocket',
      shooter,
      forShooterCount: settled.forShooterCount
    }));
  }
  return outcomes;
}

function buildOnePocketFoul(state, {
  foulCode,
  shooter,
  incoming,
  phase,
  isBreakShot,
  threeFoulRule,
  pocketedThisShot,
  scratchCue
}) {
  const bag = emptyBag(state.onePocket || {});
  const progress = evaluateThreeFoulProgress({
    enabled: threeFoulRule,
    consecutiveBefore: state.consecutiveFouls?.[shooter] || 0,
    warnedBefore: Boolean(state.threeFoulWarned?.[shooter])
  });

  if (progress.loss) {
    return [
      foul(foulCode, shooter, { phase, family: 'onepocket' }),
      setConsecutiveFouls({
        ...state.consecutiveFouls,
        [shooter]: progress.consecutive
      }),
      gameLoss(shooter, 'three-foul'),
      rulesEvent({ type: 'three-foul-loss', player: shooter, foulCode })
    ];
  }

  const settled = settleOnePocketStroke({
    scores: state.scores,
    bag,
    shooter,
    ballsPocketed: pocketedThisShot,
    foul: true,
    scratchCue,
    applyFoulPenalty: true
  });

  /** @type {object[]} */
  const outcomes = [
    foul(foulCode, shooter, { phase, family: 'onepocket' }),
    setConsecutiveFouls({
      ...state.consecutiveFouls,
      [shooter]: progress.consecutive
    }),
    patchState({
      onePocket: settled.bag,
      ...(isBreakShot || phase === 'break' ? { phase: 'play' } : {})
    })
  ];
  if (progress.warnNow) {
    outcomes.push(warning('three-foul-warning', shooter));
    outcomes.push(setThreeFoulWarned({
      ...state.threeFoulWarned,
      [shooter]: true
    }));
  }
  appendScoreOutcomes(outcomes, settled.scoreDeltas);
  if (settled.spotIds.length) {
    outcomes.push(spotBalls(settled.spotIds, 'one-pocket-foul'));
  }
  outcomes.push(switchShooter(incoming));
  // CSI: scratch → kitchen BIH; other fouls leave table in position (no BIH).
  if (scratchCue || foulCode === 'scratch') {
    outcomes.push(ballInHand(incoming, 'kitchen'));
  }
  if (maybeWins(outcomes, settled.scores, settled.bag.owed)) {
    return outcomes;
  }
  outcomes.push(rulesEvent({
    type: 'foul-settled',
    foulCode,
    shooter,
    incoming,
    family: 'onepocket',
    kitchen: scratchCue || foulCode === 'scratch'
  }));
  return outcomes;
}

/**
 * @param {import('./contracts.js').RulesState} state
 * @param {{ kind: string, choice: string, payload?: object }} decision
 */
export function applyOnePocketDecision(state, decision) {
  const pending = state.pendingDecision;
  const kind = decision.kind || pending?.kind;
  if (kind !== DECISION_KINDS.CHOOSE_POCKET) {
    return [];
  }
  const pocketId = decision.choice;
  if (!isFootPocket(pocketId)) {
    throw new Error(`Unknown one-pocket choice: ${pocketId}`);
  }
  const breaker = decision.payload?.breaker
    ?? pending?.payload?.breaker
    ?? state.shooter;
  const targets = assignTargetPockets(pocketId, breaker);
  return [
    patchState({
      onePocket: {
        ...emptyBag(state.onePocket || {}),
        targets
      }
    }),
    switchShooter(breaker),
    rulesEvent({
      type: 'pocket-chosen',
      breaker,
      targets,
      breakerLabel: pocketLabelShort(targets[breaker]),
      otherLabel: pocketLabelShort(targets[breaker === 1 ? 2 : 1])
    })
  ];
}

export const onePocketRules = {
  id: GAME_ONE_POCKET,
  rulesetVersion: 'behavior-shipping',
  config: {
    moneyBall: null,
    callShot: false,
    pushOut: false,
    threeFoulRule: true,
    onePocket: true,
    raceToBalls: ONE_POCKET_RACE
  },
  createInitialState(partial = {}) {
    return createInitialRulesState('onepocket', {
      ...partial,
      scores: { 1: 0, 2: 0, ...(partial.scores || {}) },
      onePocket: emptyBag(partial.onePocket || {})
    });
  },
  evaluateShot(state, physical, ctx = {}) {
    return evaluateOnePocketShot(state, physical, {
      threeFoulRule: cfg.threeFoulRule !== false,
      ...ctx
    });
  },
  applyDecision(state, decision) {
    return applyOnePocketDecision(state, decision);
  },
  helpers: {
    FOOT_POCKETS,
    FOOT_POCKET_TOP,
    FOOT_POCKET_BOTTOM,
    assignTargetPockets,
    classifyOnePocketPocketed,
    applyFoulBallPenalty,
    clearOwesAfterScoring,
    hasWonOnePocket,
    ONE_POCKET_RACE,
    pocketLabelShort,
    oppositeFootPocket,
    isFootPocket,
    settleOnePocketStroke,
    requestChoosePocketDecision
  }
};

export default onePocketRules;
