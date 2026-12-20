/**
 * Shared rotation-game (9-Ball / 10-Ball) shot evaluation — Phase 3B.
 * Pure: returns RulesOutcome[] only. Host maps presentation / table hints.
 *
 * Shipping behavior preserved (including known CSI discrepancies).
 */
import {
  classifyFoul,
  classifyPushOutFoul,
  foulInputFromPhysical
} from './fouls.js';
import { evaluateThreeFoulProgress, clearConsecutiveFoulsForPlayer } from './threeFoul.js';
import {
  isPushOutAvailableAfterBreakFoul,
  isBreakRelatedFoul
} from './pushOut.js';
import { detectIllegalCallPocketIds, calledShotMade } from './callShot.js';
import {
  foul,
  warning,
  switchShooter,
  continueShooter,
  ballInHand,
  pushOutOffer,
  clearPushOutOffer,
  requestPushOutDecision,
  requestIllegalPocketDecision,
  spotBalls,
  rackWin,
  gameLoss,
  rulesEvent,
  setConsecutiveFouls,
  setThreeFoulWarned,
  patchState
} from '../outcome.js';
import { DECISION_KINDS } from '../contracts.js';

/**
 * @param {import('../contracts.js').RulesState} state
 * @param {import('../contracts.js').PhysicalShotResult} physical
 * @param {import('../contracts.js').ShotContext & {
 *   moneyBall: number,
 *   callShot: boolean,
 *   winOnBreak: boolean,
 *   allowPushOut: boolean,
 *   threeFoulRule: boolean
 * }} ctx
 * @returns {object[]} RulesOutcome[]
 */
export function evaluateRotationShot(state, physical, ctx) {
  const shooter = state.shooter;
  const incoming = shooter === 1 ? 2 : 1;
  const balls = physical.table?.balls || [];
  const phase = ctx.isBreakShot || state.phase === 'break' ? 'break' : 'play';
  const pocketedThisShot = balls.filter((b) => b.pocketed && !b.wasPocketedBeforeShot);
  const pocketedIds = pocketedThisShot.map((b) => b.id);
  const moneyDown = pocketedIds.includes(ctx.moneyBall);
  const moneyBallObj = pocketedThisShot.find((b) => b.id === ctx.moneyBall);
  const call = ctx.call || state.call || { ballId: null, pocketId: null };

  // —— Push-out stroke ——
  if (ctx.isPushOutStroke) {
    const pushFoul = classifyPushOutFoul(physical);
    if (pushFoul) {
      return buildFoulOutcomes(state, {
        foulCode: pushFoul,
        shooter,
        incoming,
        phase: 'play',
        isBreakShot: false,
        allowPushOut: ctx.allowPushOut,
        threeFoulRule: ctx.threeFoulRule,
        moneyDown,
        moneyBall: ctx.moneyBall,
        consumePushOut: true
      });
    }
    const pushOutOutcomes = [];
    // A legal push-out never wins the rack. A money ball pocketed on it is spotted,
    // including while the incoming player is deciding whether to accept or return.
    if (moneyDown) {
      pushOutOutcomes.push(spotBalls([ctx.moneyBall], 'illegal-or-early-money'));
      pushOutOutcomes.push(rulesEvent({ type: 'money-ball-spot', moneyBall: ctx.moneyBall }));
    }
    pushOutOutcomes.push(
      clearPushOutOffer(),
      requestPushOutDecision(incoming, state),
      rulesEvent({ type: 'push-out-complete', shooter })
    );
    return pushOutOutcomes;
  }

  // —— Classify foul ——
  const foulInput = foulInputFromPhysical(physical, {
    ...ctx,
    disciplineFamily: 'rotation',
    isBreakShot: phase === 'break'
  }, { phase, balls });
  const foulCode = classifyFoul(foulInput);

  if (foulCode) {
    return buildFoulOutcomes(state, {
      foulCode,
      shooter,
      incoming,
      phase,
      isBreakShot: phase === 'break',
      allowPushOut: ctx.allowPushOut,
      threeFoulRule: ctx.threeFoulRule,
      moneyDown,
      moneyBall: ctx.moneyBall,
      firstBallHitId: physical.firstBallHitId ?? null,
      nextBallId: foulInput.lowestBallId ?? ctx.lowestIdAtStrokeStart ?? null,
      // First play stroke consumes the window; CSI: break fouls do not re-offer push-out.
      consumePushOut: phase === 'play'
    });
  }

  // —— Illegal call (10-Ball play) ——
  if (phase === 'play' && ctx.callShot) {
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
        clearPushOutOffer(),
        requestIllegalPocketDecision(incoming, illegalIds, state),
        rulesEvent({ type: 'illegal-call', balls: illegalIds, shooter })
      ];
    }
  }

  // —— Legal money-ball win ——
  if (isLegalMoneyWin({
    moneyDown,
    isPushOut: false,
    callShot: ctx.callShot,
    winOnBreak: ctx.winOnBreak,
    phase,
    call,
    moneyBall: ctx.moneyBall,
    moneyBallObj
  })) {
    const cleared = clearConsecutiveFoulsForPlayer(state.consecutiveFouls, shooter);
    return [
      clearPushOutOffer(),
      setConsecutiveFouls(cleared),
      setThreeFoulWarned({ ...state.threeFoulWarned, [shooter]: false }),
      rackWin(shooter, 'money-ball'),
      rulesEvent({ type: 'money-ball-win', moneyBall: ctx.moneyBall, shooter })
    ];
  }

  const cleared = clearConsecutiveFoulsForPlayer(state.consecutiveFouls, shooter);
  /** @type {object[]} */
  const outcomes = [
    ...(phase === 'play' ? [clearPushOutOffer()] : []),
    setConsecutiveFouls(cleared),
    setThreeFoulWarned({ ...state.threeFoulWarned, [shooter]: false })
  ];

  if (moneyDown) {
    outcomes.push(spotBalls([ctx.moneyBall], 'illegal-or-early-money'));
    outcomes.push(rulesEvent({ type: 'money-ball-spot', moneyBall: ctx.moneyBall }));
  }

  if (phase === 'break') {
    outcomes.push(patchState({ phase: 'play' }));
    const anyObjectPocketed = pocketedIds.length > 0;
    if (!anyObjectPocketed) {
      outcomes.push(switchShooter(incoming));
    } else {
      outcomes.push(continueShooter());
    }
    if (ctx.allowPushOut) {
      const offerTo = anyObjectPocketed ? shooter : incoming;
      outcomes.push(pushOutOffer(offerTo));
    }
    outcomes.push(rulesEvent({ type: 'break-legal', pocketedIds }));
    return outcomes;
  }

  // Play — miss switches; any (non-only-spotted-money) continue.
  // After spotting money alone with no other pocketed balls, treat as miss (switch)
  // except shipping keeps turn if other balls fell.
  const otherPocketed = pocketedIds.filter((id) => id !== ctx.moneyBall);
  if (pocketedIds.length === 0 || (moneyDown && otherPocketed.length === 0)) {
    // Only money spotted with no other balls: shipping spots and may switch on call miss;
    // for 9-ball (no call) only-money-without-win shouldn't happen on play without foul
    // (would be legal win). If we spot on play without win (shouldn't), switch.
    if (pocketedIds.length === 0) {
      outcomes.push(switchShooter(incoming));
      outcomes.push(rulesEvent({ type: 'miss', shooter }));
    } else {
      outcomes.push(switchShooter(incoming));
      outcomes.push(rulesEvent({ type: 'money-spot-turn-end', shooter }));
    }
  } else {
    outcomes.push(continueShooter());
    outcomes.push(rulesEvent({ type: 'continue', shooter, pocketedIds }));
  }
  return outcomes;
}

/**
 * Resolve a pending decision for rotation games.
 * @param {import('../contracts.js').RulesState} state
 * @param {{ kind: string, choice: string, payload?: object }} decision
 * @param {{ moneyBall: number }} cfg
 */
export function applyRotationDecision(state, decision, cfg) {
  const pending = state.pendingDecision;
  const shooter = state.shooter;
  const incoming = shooter === 1 ? 2 : 1;
  const kind = decision.kind || pending?.kind;
  const outcomes = [];

  if (kind === DECISION_KINDS.PUSH_OUT_ACCEPT_RETURN) {
    outcomes.push(clearPushOutOffer());
    if (decision.choice === 'accept-table') {
      outcomes.push(switchShooter(incoming));
      outcomes.push(rulesEvent({ type: 'push-out-accepted', by: incoming }));
    } else if (decision.choice === 'return-shot') {
      outcomes.push(continueShooter());
      outcomes.push(rulesEvent({ type: 'push-out-returned', to: shooter }));
    } else {
      throw new Error(`Unknown push-out choice: ${decision.choice}`);
    }
    return outcomes;
  }

  if (kind === DECISION_KINDS.ILLEGAL_POCKET_ACCEPT) {
    const balls = decision.payload?.balls || pending?.payload?.balls || [];
    if (balls.includes(cfg.moneyBall)) {
      outcomes.push(spotBalls([cfg.moneyBall], 'illegal-call-decision'));
    }
    if (decision.choice === 'accept-table') {
      outcomes.push(switchShooter(incoming));
      outcomes.push(rulesEvent({ type: 'illegal-call-accepted', by: incoming }));
    } else if (decision.choice === 'shooter-again') {
      outcomes.push(continueShooter());
      outcomes.push(rulesEvent({ type: 'illegal-call-reshot', shooter }));
    } else {
      throw new Error(`Unknown illegal-call choice: ${decision.choice}`);
    }
    return outcomes;
  }

  throw new Error(`Unsupported decision kind: ${kind}`);
}

export function isLegalMoneyWin({
  moneyDown,
  isPushOut,
  callShot,
  winOnBreak,
  phase,
  call,
  moneyBall,
  moneyBallObj
}) {
  if (!moneyDown || isPushOut) return false;
  if (callShot) {
    if (phase !== 'play') return false;
    return call?.ballId === moneyBall
      && Boolean(call?.pocketId)
      && moneyBallObj?.pocketedPocket === call.pocketId;
  }
  // 9-Ball: win on break or any play pocket of money ball (no call).
  if (phase === 'break') return Boolean(winOnBreak);
  return phase === 'play';
}

function buildFoulOutcomes(state, {
  foulCode,
  shooter,
  incoming,
  phase,
  isBreakShot,
  allowPushOut,
  threeFoulRule,
  moneyDown,
  moneyBall,
  firstBallHitId = null,
  nextBallId = null,
  consumePushOut = false
}) {
  const progress = evaluateThreeFoulProgress({
    enabled: threeFoulRule,
    consecutiveBefore: state.consecutiveFouls?.[shooter] || 0,
    warnedBefore: Boolean(state.threeFoulWarned?.[shooter])
  });
  const foulDetail = {
    phase,
    firstBallHitId: firstBallHitId ?? null,
    nextBallId: nextBallId ?? null
  };

  if (progress.loss) {
    const outcomes = [
      ...(consumePushOut ? [clearPushOutOffer()] : []),
      foul(foulCode, shooter, foulDetail),
      setConsecutiveFouls({
        ...state.consecutiveFouls,
        [shooter]: progress.consecutive
      }),
      gameLoss(shooter, 'three-foul'),
      rulesEvent({ type: 'three-foul-loss', player: shooter, foulCode })
    ];
    if (moneyDown) outcomes.unshift(spotBalls([moneyBall], 'foul-with-money'));
    return outcomes;
  }

  const outcomes = [
    ...(consumePushOut ? [clearPushOutOffer()] : []),
    foul(foulCode, shooter, foulDetail),
    setConsecutiveFouls({
      ...state.consecutiveFouls,
      [shooter]: progress.consecutive
    })
  ];
  if (progress.warnNow) {
    outcomes.push(warning('three-foul-warning', shooter));
    outcomes.push(setThreeFoulWarned({
      ...state.threeFoulWarned,
      [shooter]: true
    }));
  }
  if (moneyDown) {
    outcomes.push(spotBalls([moneyBall], 'foul-with-money'));
  }
  outcomes.push(switchShooter(incoming));
  outcomes.push(ballInHand(incoming, 'anywhere'));
  if (isBreakShot || phase === 'break') {
    outcomes.push(patchState({ phase: 'play' }));
  }
  const breakRelated = isBreakRelatedFoul(foulCode, { phase, isBreakShot });
  if (isPushOutAvailableAfterBreakFoul({ allowPushOut, wasBreakRelated: breakRelated })) {
    outcomes.push(pushOutOffer(incoming));
  }
  outcomes.push(rulesEvent({ type: 'foul-settled', foulCode, shooter, incoming }));
  return outcomes;
}
