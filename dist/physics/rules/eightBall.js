/**
 * 8-Ball discipline rules — Phase 3C (+ CSI illegal-break fix).
 * Helpers stay in eightBallLogic.js; this module orchestrates outcomes.
 *
 * CSI 2-3-3: illegal break → incoming chooses who breaks the re-rack (not BIH).
 * Illegal break takes precedence over a concurrent foul (e.g. scratch).
 * Legal break + foul (e.g. scratch) → ball in hand anywhere.
 */
import { createInitialRulesState, DECISION_KINDS } from './contracts.js';
import {
  classifyFoul,
  foulInputFromPhysical
} from './common/fouls.js';
import { detectIllegalCallPocketIds, calledShotMade } from './common/callShot.js';
import {
  foul,
  switchShooter,
  continueShooter,
  ballInHand,
  spotBalls,
  rackWin,
  gameLoss,
  rulesEvent,
  patchState,
  rerack,
  requestIllegalBreakRerackDecision
} from './outcome.js';
import {
  assignGroupsFromShot,
  eightPocketOutcome,
  groupForBall,
  groupLabel,
  shotContinuesInEight,
  tableIsOpen,
  isOnEight,
  legalObjectBallIds
} from '../eightBallLogic.js';
import { getGameRules, GAME_EIGHT } from '../gameRules.js';

const cfg = getGameRules(GAME_EIGHT);

/**
 * CSI 2-3-1: illegal if no object ball pocketed AND fewer than four object balls
 * contacted a cushion (or no contact at all).
 * @param {object} args
 */
export function isIllegalEightBallBreak({
  phase,
  balls,
  objectCushionCount,
  contactMade,
  firstBallHitId
}) {
  if (phase !== 'break') return false;
  if (!contactMade && firstBallHitId == null) return true;
  const objectPocketed = (balls || []).filter(
    (b) => b.pocketed && !b.wasPocketedBeforeShot && b.id !== 'cue'
  );
  return objectPocketed.length === 0 && (Number(objectCushionCount) || 0) < 4;
}

/**
 * @param {import('./contracts.js').RulesState} state
 * @param {import('./contracts.js').PhysicalShotResult} physical
 * @param {object} ctx
 */
export function evaluateEightBallShot(state, physical, ctx = {}) {
  const shooter = state.shooter;
  const incoming = shooter === 1 ? 2 : 1;
  const balls = physical.table?.balls || [];
  const phase = ctx.isBreakShot || state.phase === 'break' ? 'break' : 'play';
  const groups = state.eight?.groups || { 1: null, 2: null };
  const pocketedThisShot = balls.filter((b) => b.pocketed && !b.wasPocketedBeforeShot);
  const pocketedIds = pocketedThisShot.map((b) => b.id);
  // Break continue/pass must ignore cue / non-object ids (illegal-break already does).
  const objectPocketedIds = pocketedIds.filter((id) => typeof id === 'number');
  const eightDown = pocketedIds.includes(8);
  const eightBall = pocketedThisShot.find((b) => b.id === 8);
  const call = ctx.call || state.call || { ballId: null, pocketId: null };
  const cushionCount = (physical.objectCushionIds || []).length;

  // Session settle often omits legalObjectIdsAtStrokeStart. If null, classifyFoul
  // treats every first contact as wrong_ball_first — including open-table shots.
  // Derive from groups + pre-shot live balls when the host/session did not stamp ids.
  let legalObjectIdsAtStrokeStart = ctx.legalObjectIdsAtStrokeStart
    || state.eight?.legalIdsAtStrokeStart
    || null;
  if (!Array.isArray(legalObjectIdsAtStrokeStart)) {
    const startBalls = balls.map((b) => ({
      ...b,
      pocketed: Boolean(b.wasPocketedBeforeShot),
      visible: !b.wasPocketedBeforeShot
    }));
    legalObjectIdsAtStrokeStart = legalObjectBallIds(startBalls, groups, shooter, {
      isBreak: phase === 'break'
    });
  }

  const foulInput = foulInputFromPhysical(physical, {
    ...ctx,
    disciplineFamily: 'eightball',
    isBreakShot: phase === 'break',
    legalObjectIdsAtStrokeStart
  }, { phase, balls });
  const foulCode = classifyFoul(foulInput);

  // CSI 2-3-3: illegal break (with or without foul) → re-rack choice, not BIH.
  const illegalBreak = isIllegalEightBallBreak({
    phase,
    balls,
    objectCushionCount: cushionCount,
    contactMade: physical.contactMade,
    firstBallHitId: physical.firstBallHitId
  });
  if (illegalBreak) {
    const code = foulCode && foulCode !== 'scratch'
      ? foulCode
      : (physical.contactMade ? 'break_insufficient_cushions' : 'no_contact');
    return [
      foul(code, shooter, { phase, illegalBreak: true }),
      // Incoming owns the re-rack choice — flip HUD off the breaker immediately.
      switchShooter(incoming),
      requestIllegalBreakRerackDecision(incoming, state, {
        originalBreaker: shooter,
        foulCode: code,
        scratched: Boolean(physical.cueScratched)
      }),
      rulesEvent({
        type: 'illegal-break-eight',
        shooter,
        incoming,
        foulCode: code,
        scratched: Boolean(physical.cueScratched)
      })
    ];
  }

  // Eight pocketed on an otherwise legal break / play stroke.
  if (eightDown) {
    const foulForEight = foulCode
      ? (physical.cueScratched || foulCode === 'scratch' ? 'scratch' : foulCode)
      : null;
    const ballsForEightCheck = balls.map((ball) => (
      ball.id === 8 ? { ...ball, pocketed: false, visible: true } : ball
    ));
    const resolvedPocket = call.pocketId
      || ((call.ballId === 8) ? eightBall?.pocketedPocket : null);
    const outcome = eightPocketOutcome({
      balls: ballsForEightCheck,
      groups,
      shooter,
      foul: foulForEight,
      calledPocket: resolvedPocket,
      eightPocketId: eightBall?.pocketedPocket || null,
      isBreakShot: phase === 'break'
    });

    if (outcome.type === 'win') {
      return [
        rackWin(shooter, 'eight-ball'),
        rulesEvent({ type: 'eight-win', shooter })
      ];
    }
    if (outcome.type === 'loss') {
      return [
        gameLoss(shooter, outcome.reason),
        rulesEvent({ type: 'eight-loss', shooter, reason: outcome.reason })
      ];
    }
    // Spot 8 on legal break
    const outcomes = [
      spotBalls([8], 'eight-on-break'),
      rulesEvent({ type: 'eight-spot-break' })
    ];
    if (foulCode) {
      return [
        ...outcomes,
        ...buildEightFoul(foulCode, shooter, incoming, phase)
      ];
    }
    outcomes.push(patchState({ phase: 'play' }));
    const otherObjectPocketed = objectPocketedIds.filter((id) => id !== 8);
    if (otherObjectPocketed.length === 0 && objectPocketedIds.includes(8)) {
      outcomes.push(continueShooter());
    } else if (objectPocketedIds.length === 0) {
      outcomes.push(switchShooter(incoming));
    } else {
      outcomes.push(continueShooter());
    }
    outcomes.push(rulesEvent({ type: 'break-legal-eight', pocketedIds: objectPocketedIds }));
    return outcomes;
  }

  if (foulCode) {
    return buildEightFoul(foulCode, shooter, incoming, phase);
  }

  // CSI pocket safety (play only): declare safety → legal hit still required above.
  // Balls pocketed stay down; turn ends; open-table groups are NOT assigned on a safety.
  const safetyCalled = Boolean(ctx.safetyCalled) && phase === 'play';
  if (safetyCalled) {
    return [
      switchShooter(incoming),
      rulesEvent({
        type: 'safety-eight',
        shooter,
        pocketedIds: objectPocketedIds,
        tip: objectPocketedIds.length
          ? 'Safety — pocketed ball(s) stay down; opponent shoots'
          : 'Safety — opponent shoots'
      })
    ];
  }

  // Missed call (8 still up): end of inning; balls stay down — no decision card (shipping).
  if (phase === 'play' && cfg.callShot) {
    let illegalIds = detectIllegalCallPocketIds({
      callShot: true,
      phase,
      isPushOut: false,
      call,
      balls
    });
    if (
      illegalIds.length === 0
      && pocketedIds.length > 0
      && !calledShotMade(call, balls)
    ) {
      illegalIds = [...pocketedIds];
    }
    if (illegalIds.length > 0) {
      return [
        switchShooter(incoming),
        rulesEvent({
          type: 'illegal-call-eight',
          balls: illegalIds,
          tip: 'missed-call-end-inning'
        })
      ];
    }
  }

  const outcomes = [];
  if (phase === 'break') {
    // CSI / shipping: balls pocketed on the break stay down, but the table stays
    // OPEN — groups are assigned only on a later open-table play shot.
    outcomes.push(patchState({ phase: 'play' }));
    if (objectPocketedIds.length === 0) {
      outcomes.push(switchShooter(incoming));
    } else {
      outcomes.push(continueShooter());
    }
    outcomes.push(rulesEvent({
      type: 'break-legal-eight',
      pocketedIds: objectPocketedIds,
      open: true
    }));
    return outcomes;
  }

  const groupsBefore = groups;
  const assignIds = (call.ballId && groupForBall(call.ballId))
    ? [call.ballId, ...pocketedIds.filter((id) => id !== call.ballId)]
    : pocketedIds;
  const nextGroups = assignGroupsFromShot(groupsBefore, assignIds, shooter);
  if (nextGroups !== groupsBefore) {
    outcomes.push(patchState({
      eight: {
        ...(state.eight || {}),
        groups: nextGroups
      }
    }));
    outcomes.push(rulesEvent({
      type: 'group-assigned',
      shooter,
      shooterGroup: nextGroups[shooter],
      otherGroup: nextGroups[incoming],
      shooterLabel: groupLabel(nextGroups[shooter]),
      otherLabel: groupLabel(nextGroups[incoming])
    }));
  }

  const continued = shotContinuesInEight(pocketedIds, groupsBefore, shooter);
  if (!continued) {
    outcomes.push(switchShooter(incoming));
    outcomes.push(rulesEvent({
      type: 'miss-eight',
      tableOpen: tableIsOpen(nextGroups),
      shooterGroup: nextGroups[shooter]
    }));
  } else {
    outcomes.push(continueShooter());
    outcomes.push(rulesEvent({ type: 'continue-eight', pocketedIds }));
  }

  return outcomes;
}

/**
 * Resolve pending 8-ball decisions (illegal-break re-rack).
 * @param {import('./contracts.js').RulesState} state
 * @param {{ kind: string, choice: string, payload?: object }} decision
 */
export function applyEightBallDecision(state, decision) {
  const pending = state.pendingDecision;
  const kind = decision.kind || pending?.kind;
  if (kind !== DECISION_KINDS.ILLEGAL_BREAK_RERACK) {
    return [];
  }

  const originalBreaker = decision.payload?.originalBreaker
    ?? pending?.payload?.originalBreaker
    ?? state.shooter;
  const incoming = originalBreaker === 1 ? 2 : 1;
  let breaker;
  if (decision.choice === 'incoming-breaks') {
    breaker = incoming;
  } else if (decision.choice === 'original-breaks') {
    breaker = originalBreaker;
  } else {
    throw new Error(`Unknown illegal-break choice: ${decision.choice}`);
  }

  return [
    rerack('illegal-break'),
    patchState({
      phase: 'break',
      eight: { groups: { 1: null, 2: null }, legalIdsAtStrokeStart: null }
    }),
    switchShooter(breaker),
    rulesEvent({
      type: 'illegal-break-resolved',
      breaker,
      choice: decision.choice,
      originalBreaker
    })
  ];
}

function buildEightFoul(foulCode, shooter, incoming, phase) {
  const outcomes = [
    foul(foulCode, shooter, { phase }),
    switchShooter(incoming),
    ballInHand(incoming, 'anywhere'),
    rulesEvent({ type: 'foul-settled', foulCode, shooter, incoming, family: 'eightball' })
  ];
  if (phase === 'break') {
    outcomes.push(patchState({ phase: 'play' }));
  }
  return outcomes;
}

export const eightBallRules = {
  id: GAME_EIGHT,
  rulesetVersion: 'behavior-shipping',
  config: {
    moneyBall: 8,
    callShot: true,
    pushOut: false,
    threeFoulRule: false,
    groups: true
  },
  createInitialState(partial = {}) {
    return createInitialRulesState('eightball', {
      ...partial,
      eight: {
        groups: { 1: null, 2: null },
        legalIdsAtStrokeStart: null,
        ...(partial.eight || {})
      }
    });
  },
  evaluateShot(state, physical, ctx = {}) {
    return evaluateEightBallShot(state, physical, ctx);
  },
  applyDecision(state, decision) {
    return applyEightBallDecision(state, decision);
  },
  helpers: {
    assignGroupsFromShot,
    eightPocketOutcome,
    legalObjectBallIds,
    tableIsOpen,
    isOnEight,
    groupLabel,
    groupForBall,
    isIllegalEightBallBreak
  }
};

export default eightBallRules;
