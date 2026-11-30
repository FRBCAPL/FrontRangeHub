/**
 * Phase 4E — AI player command adapter (isolated).
 *
 * Reuses shipping computerOpponent planners unchanged.
 * All mutations go through session.dispatch with trusted AI actor context.
 * NOT wired into SimplePoolGame (Phase 4F only).
 *
 * Scheduling/thinking delays live here — outside physics/rules authority.
 */
import { planComputerShot, computerTakesTheTable } from '../../computerOpponent.js';
import { FOOT_POCKET_BOTTOM } from '../../onePocketLogic.js';
import { legalObjectBallIds } from '../../eightBallLogic.js';
import {
  ADAPTER_CONTRACT_VERSION,
  makeCommand,
  trustedContext,
  COMMAND_TYPES
} from './adapterCommon.js';
import { SESSION_LIFECYCLE, SESSION_EVENT_TYPES } from '../contracts.js';

/**
 * @param {object} args
 * @param {object} args.session
 * @param {string} args.playerId
 * @param {number} [args.seat=2]
 * @param {number} [args.thinkDelayMs=700]
 * @param {number} [args.decisionDelayMs=700]
 * @param {(ms: number, fn: Function) => any} [args.scheduler]  injectable for tests
 * @param {(id: any) => void} [args.cancelScheduled]
 */
export function createAiPlayerAdapter({
  session,
  playerId,
  seat = 2,
  thinkDelayMs = 700,
  decisionDelayMs = 700,
  scheduler = defaultScheduler,
  cancelScheduled = defaultCancel
} = {}) {
  if (!session || typeof session.dispatch !== 'function') {
    throw new Error('createAiPlayerAdapter requires a session');
  }
  if (playerId == null || playerId === '') {
    throw new Error('createAiPlayerAdapter requires trusted playerId');
  }

  let disposed = false;
  let enabled = true;
  let autoPlay = false;
  let pendingTimer = null;
  let actionSeq = 0;
  /** @type {object|null} */
  let epoch = null;
  const unsubs = [];

  const ctx = () => trustedContext({ actorId: playerId, adapter: 'ai' });

  function captureEpoch(snap = session.getSnapshot()) {
    return {
      matchId: snap.match?.matchId ?? null,
      gameId: snap.match?.gameId ?? null,
      stateVersion: snap.stateVersion,
      lifecycle: snap.lifecycle,
      pendingDecisionId: snap.pendingDecision?.id ?? null,
      shooter: snap.rules?.shooter ?? null
    };
  }

  function epochMatches(snap, expected) {
    if (!expected) return false;
    return expected.matchId === (snap.match?.matchId ?? null)
      && expected.gameId === (snap.match?.gameId ?? null)
      && expected.stateVersion === snap.stateVersion
      && expected.lifecycle === snap.lifecycle
      && expected.pendingDecisionId === (snap.pendingDecision?.id ?? null)
      && expected.shooter === (snap.rules?.shooter ?? null);
  }

  function cancelPending(reason = 'cancel') {
    if (pendingTimer != null) {
      cancelScheduled(pendingTimer);
      pendingTimer = null;
    }
    actionSeq += 1;
    return reason;
  }

  function schedule(delayMs, expectedEpoch, fn) {
    cancelPending('reschedule');
    const mySeq = actionSeq;
    const handle = scheduler(delayMs, () => {
      pendingTimer = null;
      if (disposed || !enabled || mySeq !== actionSeq) return;
      const snap = session.getSnapshot();
      if (!epochMatches(snap, expectedEpoch)) {
        return; // stale — silently drop
      }
      fn(snap);
    });
    pendingTimer = handle;
    return handle;
  }

  function isAiTurn(snap) {
    const shooter = snap.rules?.shooter;
    const p = (snap.players || []).find((pl) => String(pl.id) === String(playerId));
    const mySeat = p ? Number(p.seat) : seat;
    return Number(shooter) === Number(mySeat);
  }

  function isAiDecision(snap) {
    const pending = snap.pendingDecision;
    if (!pending) return false;
    const p = (snap.players || []).find((pl) => String(pl.id) === String(playerId));
    const mySeat = p ? Number(p.seat) : seat;
    return Number(pending.toPlayer) === Number(mySeat);
  }

  function dispatch(type, payload, expectedEpoch) {
    const snap = session.getSnapshot();
    if (expectedEpoch && !epochMatches(snap, expectedEpoch)) {
      return {
        ok: false,
        reason: 'stale-ai-action',
        errors: ['epoch-mismatch']
      };
    }
    return session.dispatch(
      makeCommand(type, snap.stateVersion, payload),
      ctx()
    );
  }

  function buildPlanArgs(snap) {
    const cue = snap.table?.cueBall || { x: 0, y: 0 };
    const balls = snap.table?.balls || [];
    const isBreak = snap.rules?.phase === 'break';
    const kitchen = Boolean(cue.ballInHand && cue.region === 'kitchen')
      || (isBreak && !cue.ballInHand);
    let legalBallIds = null;
    if (snap.discipline === 'eightball') {
      legalBallIds = legalObjectBallIds(
        balls,
        snap.rules?.eight?.groups || { 1: null, 2: null },
        snap.rules?.shooter || seat
      );
    }
    const targetPocketId = snap.rules?.onePocket?.targets?.[snap.rules?.shooter] || null;
    return {
      cue,
      balls,
      ballInHand: Boolean(cue.ballInHand) || kitchen,
      kitchenBallInHand: kitchen,
      isBreakShot: isBreak,
      pushOutAvailable: Boolean(snap.rules?.pushOut?.available),
      legalBallIds,
      targetPocketId
    };
  }

  /**
   * Plan + submit intent + begin shot (after think delay when scheduled).
   * Synchronous path used by schedule callback and tests.
   */
  function executeShotNow(expectedEpoch) {
    const snap = session.getSnapshot();
    if (!epochMatches(snap, expectedEpoch)) {
      return { ok: false, reason: 'stale-ai-action', errors: ['epoch-mismatch'] };
    }
    if (snap.lifecycle !== SESSION_LIFECYCLE.RACK_ACTIVE
      && snap.lifecycle !== SESSION_LIFECYCLE.INTENT_ACCEPTED) {
      return { ok: false, reason: 'invalid-lifecycle', errors: [snap.lifecycle] };
    }
    if (!isAiTurn(snap)) {
      return { ok: false, reason: 'wrong-turn', errors: ['not-ai-turn'] };
    }

    const plan = planComputerShot(buildPlanArgs(snap));
    if (plan?.cue && (snap.table?.cueBall?.ballInHand || snap.rules?.phase === 'break')) {
      const placed = dispatch(COMMAND_TYPES.PLACE_CUE, {
        x: plan.cue.x,
        y: plan.cue.y,
        region: snap.table?.cueBall?.region
          || (snap.rules?.phase === 'break' ? 'kitchen' : 'anywhere')
      }, expectedEpoch);
      if (!placed.ok) {
        // Continue with current cue position if placement rejected
      } else {
        expectedEpoch = captureEpoch();
      }
    }

    if (plan?.calledBall != null || plan?.calledPocket != null) {
      dispatch(COMMAND_TYPES.SET_CALL, {
        ballId: plan.calledBall ?? null,
        pocketId: plan.calledPocket ?? null
      }, expectedEpoch);
      expectedEpoch = captureEpoch();
    }

    const intent = {
      // Planner aim error already baked into aimAngle — strikeKind computer
      // applies only handleShoot CPU jitter (no double planner miss).
      angle: plan.aimAngle,
      power: plan.power,
      english: plan.english ?? 0,
      englishDirection: plan.englishDirection ?? 90,
      timingOffset: 0,
      strikeKind: 'computer',
      call: {
        ballId: plan.calledBall ?? null,
        pocketId: plan.calledPocket ?? null
      },
      isPushOut: Boolean(plan.pushOut)
    };
    const submitted = dispatch(COMMAND_TYPES.SUBMIT_SHOT_INTENT, intent, expectedEpoch);
    if (!submitted.ok) return submitted;
    expectedEpoch = captureEpoch();
    const began = dispatch(COMMAND_TYPES.BEGIN_SHOT, {}, expectedEpoch);
    if (began.ok && typeof session.runPhysicsUntilRest === 'function') {
      // Isolated harness convenience — production 4F uses presentation rAF stepping
      session.runPhysicsUntilRest();
    }
    return began;
  }

  function executeDecisionNow(expectedEpoch) {
    const snap = session.getSnapshot();
    if (!epochMatches(snap, expectedEpoch)) {
      return { ok: false, reason: 'stale-ai-action', errors: ['epoch-mismatch'] };
    }
    const pending = snap.pendingDecision;
    if (!pending || !isAiDecision(snap)) {
      return { ok: false, reason: 'no-pending-decision', errors: [] };
    }

    let option = pending.options?.[0];
    if (pending.kind === 'choose-pocket') {
      // Shipping AI: FOOT_POCKET_BOTTOM
      option = pending.options.includes(FOOT_POCKET_BOTTOM)
        ? FOOT_POCKET_BOTTOM
        : pending.options[0];
    } else if (pending.kind === 'illegal-break-rerack') {
      // Shipping: takeIllegalBreakMyself → incoming-breaks
      option = 'incoming-breaks';
    } else if (
      pending.kind === 'push-out-accept-return'
      || pending.kind === 'illegal-pocket-accept'
    ) {
      const take = computerTakesTheTable(
        snap.table.cueBall,
        snap.table.balls,
        {
          spotMoney: pending.kind === 'illegal-pocket-accept',
          moneyBall: snap.discipline === 'nineball' ? 9 : 10,
          legalBallIds: snap.discipline === 'eightball'
            ? legalObjectBallIds(
              snap.table.balls,
              snap.rules?.eight?.groups || { 1: null, 2: null },
              pending.toPlayer
            )
            : null,
          targetPocketId: snap.rules?.onePocket?.targets?.[pending.toPlayer] || null
        }
      );
      if (pending.kind === 'push-out-accept-return') {
        option = take ? 'accept-table' : 'return-shot';
      } else {
        option = take ? 'accept-table' : 'shooter-again';
      }
    }

    return dispatch(COMMAND_TYPES.RESOLVE_DECISION, {
      decisionId: pending.id,
      option
    }, expectedEpoch);
  }

  function considerAutoPlay() {
    if (!autoPlay || disposed || !enabled) return;
    const snap = session.getSnapshot();
    if (snap.lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE
      || snap.lifecycle === SESSION_LIFECYCLE.CLOSED
      || snap.lifecycle === SESSION_LIFECYCLE.GAME_COMPLETE
      || snap.lifecycle === SESSION_LIFECYCLE.SIMULATION_FAULT
      || snap.lifecycle === SESSION_LIFECYCLE.SETTLEMENT_FAULT
      || snap.lifecycle === SESSION_LIFECYCLE.SHOT_IN_FLIGHT
      || snap.lifecycle === SESSION_LIFECYCLE.AWAITING_SETTLEMENT) {
      cancelPending('lifecycle-block');
      return;
    }

    if (snap.lifecycle === SESSION_LIFECYCLE.AWAITING_DECISION && isAiDecision(snap)) {
      const expected = captureEpoch(snap);
      epoch = expected;
      schedule(decisionDelayMs, expected, () => executeDecisionNow(expected));
      return;
    }

    if (
      (snap.lifecycle === SESSION_LIFECYCLE.RACK_ACTIVE
        || snap.lifecycle === SESSION_LIFECYCLE.INTENT_ACCEPTED)
      && isAiTurn(snap)
      && !snap.pendingDecision
    ) {
      const expected = captureEpoch(snap);
      epoch = expected;
      schedule(thinkDelayMs, expected, () => executeShotNow(expected));
    }
  }

  function onEvent(ev) {
    // Any authoritative change invalidates in-flight AI work
    cancelPending(`event:${ev.type}`);
    if (
      ev.type === SESSION_EVENT_TYPES.STATE_COMMITTED
      || ev.type === SESSION_EVENT_TYPES.LIFECYCLE_CHANGED
      || ev.type === SESSION_EVENT_TYPES.DECISION_REQUIRED
      || ev.type === SESSION_EVENT_TYPES.SETTLEMENT_COMMITTED
      || ev.type === SESSION_EVENT_TYPES.GAME_COMPLETE
      || ev.type === SESSION_EVENT_TYPES.MATCH_COMPLETE
      || ev.type === SESSION_EVENT_TYPES.SIMULATION_FAULT
      || ev.type === SESSION_EVENT_TYPES.SETTLEMENT_FAULT
    ) {
      if (autoPlay) considerAutoPlay();
    }
  }

  unsubs.push(session.subscribe(onEvent));

  return {
    kind: 'ai-player',
    version: ADAPTER_CONTRACT_VERSION,
    playerId,
    seat,
    productionWiring: 'isolated-until-4f',
    strategySource: 'computerOpponent.js (unchanged)',
    setEnabled: (v) => {
      enabled = Boolean(v);
      if (!enabled) cancelPending('disabled');
    },
    setAutoPlay: (v) => {
      autoPlay = Boolean(v);
      if (autoPlay) considerAutoPlay();
      else cancelPending('autoplay-off');
    },
    cancelPending: () => cancelPending('manual'),
    /** Test/harness: run AI shot immediately if epoch still valid */
    playShotNow: () => {
      const expected = captureEpoch();
      return executeShotNow(expected);
    },
    playDecisionNow: () => {
      const expected = captureEpoch();
      return executeDecisionNow(expected);
    },
    getEpoch: () => (epoch ? { ...epoch } : null),
    hasPendingSchedule: () => pendingTimer != null,
    dispose: () => {
      disposed = true;
      autoPlay = false;
      cancelPending('dispose');
      while (unsubs.length) {
        try {
          unsubs.pop()();
        } catch {
          /* ignore */
        }
      }
    },
    isDisposed: () => disposed
  };
}

function defaultScheduler(ms, fn) {
  return setTimeout(fn, ms);
}

function defaultCancel(id) {
  clearTimeout(id);
}
