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
import { getPlayPoolAdminSettings } from '../../admin/playPoolAdminStore.js';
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
 * @param {(plan: object) => void} [args.onTelegraph]  host aim UI before stroke
 */
export function createAiPlayerAdapter({
  session,
  playerId,
  seat = 2,
  thinkDelayMs = 700,
  decisionDelayMs = 700,
  scheduler = defaultScheduler,
  cancelScheduled = defaultCancel,
  onTelegraph = null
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
  /** Prevents PLACE_CUE/SET_CALL mid-execute from re-arming another AI think. */
  let executing = false;
  /** @type {object|null} */
  let epoch = null;
  /** @type {object|null} plan shown on aim lines; reused at commit so UI matches stroke */
  let pendingPlan = null;
  /** @type {((plan: object) => void)|null} */
  let telegraphHandler = typeof onTelegraph === 'function' ? onTelegraph : null;
  /** @type {(() => boolean)|null} presentation gate (splash still showing) */
  let canAct = null;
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
    // 'reschedule' keeps pendingPlan so schedulePlannedShot can re-bind the same think window.
    if (reason !== 'reschedule') {
      pendingPlan = null;
    }
    actionSeq += 1;
    return reason;
  }

  function notifyTelegraph(plan) {
    if (!plan || typeof telegraphHandler !== 'function') return;
    try {
      const discipline = session.getSnapshot()?.discipline;
      const callAllowed = discipline === 'tenball'
        || discipline === 'eightball'
        || discipline === 'straightpool';
      telegraphHandler({
        aimAngle: plan.aimAngle,
        power: plan.power,
        english: plan.english ?? 0,
        englishDirection: plan.englishDirection ?? 90,
        calledBall: callAllowed ? (plan.calledBall ?? null) : null,
        calledPocket: callAllowed ? (plan.calledPocket ?? null) : null,
        pushOut: Boolean(plan.pushOut),
        cue: plan.cue || null
      });
    } catch {
      /* presentation isolation */
    }
  }

  function schedule(delayMs, expectedEpoch, fn) {
    cancelPending('reschedule');
    const mySeq = actionSeq;
    const runWhenAllowed = () => {
      pendingTimer = null;
      if (disposed || !enabled || mySeq !== actionSeq) return;
      const snap = session.getSnapshot();
      if (!epochMatches(snap, expectedEpoch)) {
        return; // stale — silently drop
      }
      // Wait out foul/win splash (presentation gate) without clearing pendingPlan.
      if (typeof canAct === 'function' && !canAct()) {
        pendingTimer = scheduler(150, runWhenAllowed);
        return;
      }
      fn(snap);
    };
    pendingTimer = scheduler(delayMs, runWhenAllowed);
    return pendingTimer;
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
    } else if (snap.discipline === 'straightpool') {
      // Straight Pool: any object ball is legal — pass all live object ball ids.
      legalBallIds = balls
        .filter((b) => b.visible && !b.pocketed && typeof b.id === 'number')
        .map((b) => b.id);
    }
    const targetPocketId = snap.rules?.onePocket?.targets?.[snap.rules?.shooter] || null;
    const random = typeof session.getRngStream === 'function'
      ? session.getRngStream('ai')
      : Math.random;
    let strength = 'easy';
    try {
      strength = getPlayPoolAdminSettings().computerStrength || 'easy';
    } catch {
      strength = 'easy';
    }
    return {
      cue,
      balls,
      ballInHand: Boolean(cue.ballInHand) || kitchen,
      kitchenBallInHand: kitchen,
      isBreakShot: isBreak,
      pushOutAvailable: Boolean(snap.rules?.pushOut?.available),
      legalBallIds,
      targetPocketId,
      discipline: snap.discipline || null,
      random,
      strength
    };
  }

  /**
   * Plan + submit intent + begin shot (after think delay when scheduled).
   * Synchronous path used by schedule callback and tests.
   * @param {object} expectedEpoch
   * @param {object} [planOverride]  same plan already telegraphed to host aim UI
   */
  function executeShotNow(expectedEpoch, planOverride = null) {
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

    executing = true;
    try {
      const plan = planOverride || pendingPlan || planComputerShot(buildPlanArgs(snap));
      pendingPlan = null;
      if (!plan) {
        return { ok: false, reason: 'no-plan', errors: ['planComputerShot'] };
      }
      // Keep aim chrome aligned even if host subscribed after schedule.
      notifyTelegraph(plan);

      if (plan.cue && (snap.table?.cueBall?.ballInHand || snap.rules?.phase === 'break')) {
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

      // 9-Ball / One Pocket never call — keep session call empty even if planner names a target.
      const discipline = snap.discipline;
      const callAllowed = discipline === 'tenball'
        || discipline === 'eightball'
        || discipline === 'straightpool';
      const callBall = callAllowed ? (plan.calledBall ?? null) : null;
      const callPocket = callAllowed ? (plan.calledPocket ?? null) : null;

      if (callBall != null || callPocket != null) {
        dispatch(COMMAND_TYPES.SET_CALL, {
          ballId: callBall,
          pocketId: callPocket
        }, expectedEpoch);
        expectedEpoch = captureEpoch();
      }

      const intent = {
        // Planner aim error already baked into aimAngle.
        // Computer strike jitter comes from trusted players[].controller === 'computer'.
        angle: plan.aimAngle,
        power: plan.power,
        english: plan.english ?? 0,
        englishDirection: plan.englishDirection ?? 90,
        timingOffset: 0,
        powerOffset: 0,
        call: {
          ballId: callBall,
          pocketId: callPocket
        },
        isPushOut: Boolean(plan.pushOut) && Boolean(snap.rules?.pushOut?.available)
      };
      const submitted = dispatch(COMMAND_TYPES.SUBMIT_SHOT_INTENT, intent, expectedEpoch);
      if (!submitted.ok) return submitted;
      expectedEpoch = captureEpoch();
      const began = dispatch(COMMAND_TYPES.BEGIN_SHOT, {}, expectedEpoch);
      if (began.ok && typeof session.runPhysicsUntilRest === 'function') {
        // Isolated harness convenience — production 4F uses presentation rAF stepping
        // (runPhysicsUntilRest no-ops when an animation owner holds the flight).
        session.runPhysicsUntilRest();
      }
      return began;
    } finally {
      executing = false;
      // Events during execute were ignored (executing gate). Re-arm if still our turn.
      if (autoPlay) {
        try {
          considerAutoPlay();
        } catch {
          /* isolate */
        }
      }
    }
  }

  /**
   * Wait for presentation/splash gate, telegraph aim, then commit after think delay.
   * Telegraphing before the gate painted aim under the turn splash and the stroke
   * often fired before the player could see the lines.
   */
  function schedulePlannedShot(snap) {
    const expected = captureEpoch(snap);
    const plan = planComputerShot(buildPlanArgs(snap));
    if (!plan) return;
    epoch = expected;
    pendingPlan = plan;
    schedule(0, expected, () => {
      notifyTelegraph(plan);
      schedule(thinkDelayMs, expected, () => executeShotNow(expected, plan));
    });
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
    } else if (pending.kind === 'opening-break-violation') {
      // Straight Pool AI: CSI 6-4/6-6 — accept-table (simpler than risking repeated re-rack).
      option = pending.options.includes('accept-table') ? 'accept-table' : pending.options[0];
    } else if (pending.kind === 'deliberate-foul-choice') {
      // Straight Pool AI: CSI 6-17 — prefer accept-table (least disruptive).
      option = pending.options.includes('accept-table') ? 'accept-table' : pending.options[0];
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
    if (!autoPlay || disposed || !enabled || executing) return;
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
      // Already thinking on this epoch — keep telegraphed aim; don't re-plan.
      if (pendingTimer != null && pendingPlan && epochMatches(snap, epoch)) {
        return;
      }
      schedulePlannedShot(snap);
    }
  }

  function onEvent(ev) {
    // Mid-execute PLACE_CUE/SET_CALL must not cancel the stroke we are committing.
    if (executing) return;
    // Bookkeeping / high-frequency ticks must not cancel an armed think window.
    // COMMAND_ACCEPTED always follows the last STATE_COMMITTED for a dispatch
    // (e.g. START_NEXT_GAME) — cancelling here left the computer idle on breaks.
    if (
      ev.type === SESSION_EVENT_TYPES.COMMAND_ACCEPTED
      || ev.type === SESSION_EVENT_TYPES.COMMAND_REJECTED
      || ev.type === SESSION_EVENT_TYPES.PHYSICS_STEPPED
    ) {
      return;
    }
    // Authoritative change invalidates in-flight AI work; always re-arm when autoplay.
    cancelPending(`event:${ev.type}`);
    if (autoPlay) considerAutoPlay();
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
    /** Host aim-line telegraph (reattach-safe for HMR remounts). */
    setOnTelegraph: (fn) => {
      telegraphHandler = typeof fn === 'function' ? fn : null;
    },
    /** Presentation splash gate — return false while coaching splash should block AI. */
    setCanAct: (fn) => {
      canAct = typeof fn === 'function' ? fn : null;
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
      telegraphHandler = null;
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
