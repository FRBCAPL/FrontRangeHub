/**
 * Maps a validated rotation rules plan onto host responsibilities.
 * Does not re-evaluate fouls/wins — only applies plan fields + hints.
 *
 * `deps` is provided by SimplePoolGame (React setters / existing helpers).
 * Phase 4 session will replace deps with an atomic store commit.
 */

/**
 * @param {import('./applyOutcomesAdapter.js').HostApplyPlan} plan
 * @param {object} deps
 */
export function commitRotationPlan(plan, deps) {
  if (!plan?.ok) {
    const err = new Error(
      `Rotation rules plan rejected: ${(plan?.errors || ['unknown']).join(', ')}`
    );
    err.plan = plan;
    throw err;
  }

  const state = plan.nextRulesState;
  deps.onRulesState?.(state);

  // Table intents first (spotting / BIH placement) — part of future atomic commit.
  for (const th of plan.tableHints || []) {
    if (th.kind === 'spot-balls' && th.ids?.length) {
      deps.spotObjectBalls?.(th.ids, th.reason);
    }
    if (th.kind === 'ball-in-hand-placement') {
      deps.applyBallInHand?.(th.player, th.region);
    }
    if (th.kind === 'rerack') {
      deps.rerack?.(th.reason);
    }
  }

  // Authoritative rules mirrors
  deps.syncShooter?.(state.shooter);
  deps.syncPhase?.(state.phase);
  deps.syncConsecutiveFouls?.(state.consecutiveFouls);
  deps.syncThreeFoulWarned?.(state.threeFoulWarned);
  deps.syncPushOutAvailable?.(Boolean(state.pushOut?.available));
  if (state.eight?.groups) {
    deps.syncEightGroups?.(state.eight.groups);
  }
  if (state.onePocket) {
    deps.syncOnePocket?.(state.onePocket, state.scores);
  }

  if (plan.awaitingDecision && state.pendingDecision) {
    deps.openPendingDecision?.(state.pendingDecision);
  } else {
    deps.clearPendingDecisionUi?.();
  }

  for (const hint of plan.presentationHints || []) {
    if (hint.kind === 'foul') {
      deps.presentFoul?.(hint);
    } else if (hint.kind === 'warning') {
      deps.presentWarning?.(hint);
    } else if (hint.kind === 'rack-win') {
      deps.endRackWin?.(hint.winner, hint.reason);
    } else if (hint.kind === 'game-loss') {
      const winner = hint.loser === 1 ? 2 : 1;
      deps.endRackWin?.(winner, hint.reason || 'three-foul');
    } else if (hint.kind === 'ball-in-hand') {
      // placement already via tableHints; optional tip
      deps.presentBallInHand?.(hint);
    } else if (hint.kind === 'push-out-offer') {
      deps.presentPushOutOffer?.(hint);
    } else if (hint.kind === 'spot-balls') {
      // tableHints already applied
    } else if (hint.kind === 'event') {
      deps.presentEvent?.(hint.event);
    }
  }

  deps.markShotSettled?.();
  return state;
}

/**
 * Build PhysicalShotResult + shot context from host sensors (pure).
 */
export function buildRotationEvalInput({
  rulesState,
  cueVisible,
  balls,
  firstBallHitId,
  contactMade,
  railAfterContact,
  objectCushionIds,
  cueCushionBeforeContact,
  isBreakShot,
  isPushOutStroke,
  lowestIdAtStrokeStart,
  call,
  moneyBall,
  callShot,
  winOnBreak,
  allowPushOut,
  threeFoulRule,
  legalObjectIdsAtStrokeStart = null,
  physicsEngineVersion = '2a.0.0'
}) {
  const physical = {
    physicsEngineVersion,
    subSteps: 16,
    frames: 0,
    cueScratched: !cueVisible,
    pocketed: (balls || [])
      .filter((b) => b.pocketed && !b.wasPocketedBeforeShot)
      .map((b) => ({ id: b.id, pocketId: b.pocketedPocket || null })),
    firstBallHitId: firstBallHitId ?? null,
    contactMade: Boolean(contactMade),
    railAfterContact: Boolean(railAfterContact),
    objectCushionIds: objectCushionIds ? [...objectCushionIds] : [],
    cueCushionBeforeContact: Boolean(cueCushionBeforeContact),
    events: [],
    table: {
      balls: (balls || []).map((b) => ({
        id: b.id,
        pocketed: Boolean(b.pocketed),
        wasPocketedBeforeShot: Boolean(b.wasPocketedBeforeShot),
        pocketedPocket: b.pocketedPocket || null,
        visible: b.visible !== false
      })),
      cueBall: { visible: cueVisible }
    }
  };
  const ctx = {
    isBreakShot: Boolean(isBreakShot),
    isPushOutStroke: Boolean(isPushOutStroke),
    disciplineFamily: 'rotation',
    lowestIdAtStrokeStart: lowestIdAtStrokeStart ?? null,
    call: call || { ballId: null, pocketId: null },
    moneyBall,
    callShot: Boolean(callShot),
    winOnBreak: Boolean(winOnBreak),
    allowPushOut: Boolean(allowPushOut),
    threeFoulRule: Boolean(threeFoulRule),
    legalObjectIdsAtStrokeStart: Array.isArray(legalObjectIdsAtStrokeStart)
      ? [...legalObjectIdsAtStrokeStart]
      : null
  };
  return { physical, ctx, rulesState };
}
