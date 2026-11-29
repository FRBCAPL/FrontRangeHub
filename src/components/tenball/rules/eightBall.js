/**
 * 8-Ball discipline rules — Phase 3C.
 * Single source of truth for pocket/group helpers remains eightBallLogic.js;
 * this module orchestrates outcomes via Phase 3 contracts.
 */
import { createInitialRulesState } from './contracts.js';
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
  patchState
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
  const eightDown = pocketedIds.includes(8);
  const eightBall = pocketedThisShot.find((b) => b.id === 8);
  const call = ctx.call || state.call || { ballId: null, pocketId: null };

  const foulInput = foulInputFromPhysical(physical, {
    ...ctx,
    disciplineFamily: 'eightball',
    isBreakShot: phase === 'break',
    legalObjectIdsAtStrokeStart: ctx.legalObjectIdsAtStrokeStart
      || state.eight?.legalIdsAtStrokeStart
      || null
  }, { phase, balls });
  const foulCode = classifyFoul(foulInput);

  // Eight pocketed — win/loss/spot owns the stroke when 8 is down.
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
    // Spot 8 on break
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
    const otherPocketed = pocketedIds.filter((id) => id !== 8);
    if (otherPocketed.length === 0 && pocketedIds.includes(8)) {
      outcomes.push(continueShooter());
    } else if (pocketedIds.length === 0) {
      outcomes.push(switchShooter(incoming));
    } else {
      outcomes.push(continueShooter());
    }
    outcomes.push(rulesEvent({ type: 'break-legal-eight', pocketedIds }));
    return outcomes;
  }

  if (foulCode) {
    return buildEightFoul(foulCode, shooter, incoming, phase);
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
    outcomes.push(patchState({ phase: 'play' }));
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

  if (phase === 'break') {
    outcomes.push(rulesEvent({
      type: 'break-legal-eight',
      pocketedIds,
      open: true
    }));
  }

  return outcomes;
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
  applyDecision() {
    return [];
  },
  helpers: {
    assignGroupsFromShot,
    eightPocketOutcome,
    legalObjectBallIds,
    tableIsOpen,
    isOnEight,
    groupLabel,
    groupForBall
  }
};

export default eightBallRules;
