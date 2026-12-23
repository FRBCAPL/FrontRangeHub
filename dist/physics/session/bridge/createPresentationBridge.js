/**
 * Phase 4F.2 — isolated presentation bridge.
 *
 * NOT wired into production SimplePoolGame (that is Phase 4F.3).
 * React shell may mount this in a harness only.
 */
import { createRenderProjection } from './renderProjection.js';
import { createGameplayProjection } from './gameplayProjection.js';
import { mapEventToPresentation } from './eventPresentation.js';
import { previewCuePlacement } from './bihPreview.js';
import { createAnimationScheduler } from './animationScheduler.js';
import { gateMsForPresentationPlan } from './presentationGate.js';
import { SESSION_EVENT_TYPES, SESSION_LIFECYCLE } from '../contracts.js';
import { createCommandEnvelope, COMMAND_TYPES } from '../contracts.js';

export const PRESENTATION_BRIDGE_VERSION = '4f.2';

/**
 * @param {object} args
 * @param {object} args.session
 * @param {object} [args.humanAdapter]
 * @param {object} [args.aiAdapter]
 * @param {(plan: object) => void} [args.onPresentation]
 * @param {(proj: object) => void} [args.onGameplay]
 * @param {(proj: object) => void} [args.onRender]
 * @param {object} [args.names]
 * @param {object} [args.rafOpts]
 */
export function createPresentationBridge({
  session,
  humanAdapter = null,
  aiAdapter = null,
  onPresentation = null,
  onGameplay = null,
  onRender = null,
  names = {},
  rafOpts = {}
} = {}) {
  if (!session || typeof session.subscribe !== 'function') {
    throw new Error('createPresentationBridge requires a session');
  }

  let disposed = false;
  let generation = 0;
  const seenPresentationKeys = new Set();
  const unsubs = [];
  let lastGameplayVersion = -1;
  let presentationGateUntil = 0;
  let aiBlockedReason = null;
  // Mutable so React remounts / HMR can reattach without a new session.
  const handlers = {
    onPresentation,
    onGameplay,
    onRender
  };

  const myGen = () => generation;

  function assertLive() {
    if (disposed) throw new Error('presentation-bridge-disposed');
  }

  function setHandlers(next = {}) {
    if ('onPresentation' in next) handlers.onPresentation = next.onPresentation;
    if ('onGameplay' in next) handlers.onGameplay = next.onGameplay;
    if ('onRender' in next) handlers.onRender = next.onRender;
  }

  function getRender() {
    assertLive();
    return createRenderProjection(session);
  }

  function getGameplay() {
    assertLive();
    return createGameplayProjection(session.getSnapshot());
  }

  function publishGameplay(force = false) {
    const snap = session.getSnapshot();
    if (!force && snap.stateVersion === lastGameplayVersion) return;
    lastGameplayVersion = snap.stateVersion;
    const proj = createGameplayProjection(snap);
    if (typeof handlers.onGameplay === 'function') {
      try {
        handlers.onGameplay(proj);
      } catch {
        /* isolate */
      }
    }
    return proj;
  }

  const bridgeOwnerId = `bridge_${session.getSnapshot().sessionId}_${Math.random().toString(36).slice(2, 9)}`;

  const scheduler = createAnimationScheduler({
    session,
    ownerId: bridgeOwnerId,
    getRenderProjection: getRender,
    onFrame: (proj) => {
      if (disposed) return;
      if (typeof handlers.onRender === 'function') {
        try {
          handlers.onRender(proj);
        } catch {
          /* isolate */
        }
      }
      // Do NOT publishGameplay here — physics frames must not thrash React UI tree.
    },
    ...rafOpts
  });

  function presentationKey(event, plan) {
    return `${event.seq}:${plan.kind}:${plan.tipId || plan.reason || ''}`;
  }

  function emitPlans(mapped) {
    if (!mapped || disposed) return;
    for (const plan of mapped.plans) {
      const key = presentationKey({ seq: mapped.seq }, plan);
      if (seenPresentationKeys.has(key)) continue;
      seenPresentationKeys.add(key);
      if (typeof handlers.onPresentation === 'function') {
        try {
          handlers.onPresentation(Object.freeze({ ...plan, eventType: mapped.eventType, seq: mapped.seq }));
        } catch {
          /* isolate */
        }
      }
      // Gate AI for the full shipping splash window (not a short placeholder).
      if (
        plan.kind === 'foul'
        || plan.kind === 'warning'
        || plan.kind === 'game-terminal'
        || plan.kind === 'game-complete'
        || plan.kind === 'match-complete'
      ) {
        const until = Date.now() + gateMsForPresentationPlan(plan.kind);
        if (until > presentationGateUntil) {
          presentationGateUntil = until;
          aiBlockedReason = plan.kind;
        }
      }
    }
  }

  function onEvent(ev) {
    if (disposed) return;
    const snap = session.getSnapshot();
    if (ev.type === SESSION_EVENT_TYPES.SHOT_BEGAN) {
      scheduler.start();
    }
    if (ev.type === SESSION_EVENT_TYPES.PHYSICAL_SHOT_COMPLETED
      || ev.type === SESSION_EVENT_TYPES.SETTLEMENT_COMMITTED
      || ev.type === SESSION_EVENT_TYPES.SIMULATION_FAULT
      || ev.type === SESSION_EVENT_TYPES.SETTLEMENT_FAULT) {
      scheduler.stop();
    }

    // High-frequency physics ticks: Canvas via onRender only — never force gameplay UI.
    if (ev.type === SESSION_EVENT_TYPES.PHYSICS_STEPPED) {
      return;
    }

    const mapped = mapEventToPresentation({ event: ev, snapshot: snap, names });
    emitPlans(mapped);
    publishGameplay(true);

    // Stale AI cancel on transitions
    if (aiAdapter && typeof aiAdapter.cancelPending === 'function') {
      if (ev.type === SESSION_EVENT_TYPES.GAME_COMPLETE
        || ev.type === SESSION_EVENT_TYPES.MATCH_COMPLETE
        || ev.type === SESSION_EVENT_TYPES.SIMULATION_FAULT
        || ev.type === SESSION_EVENT_TYPES.SETTLEMENT_FAULT
        || ev.type === SESSION_EVENT_TYPES.SESSION_CLOSED) {
        aiAdapter.cancelPending();
      }
    }
  }

  unsubs.push(session.subscribe(onEvent));
  publishGameplay(true);

  function canAiAct() {
    if (disposed) return false;
    if (Date.now() < presentationGateUntil) return false;
    const snap = session.getSnapshot();
    if (snap.lifecycle === SESSION_LIFECYCLE.SHOT_IN_FLIGHT) return false;
    // Do NOT block on pendingDecision — the AI adapter must resolve decisions
    // assigned to it (e.g. illegal-break re-rack). Shot-taking while a decision
    // is pending is already gated inside considerAutoPlay / executeShotNow.
    if (snap.lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE
      || snap.lifecycle === SESSION_LIFECYCLE.CLOSED
      || snap.lifecycle === SESSION_LIFECYCLE.SETTLEMENT_FAULT
      || snap.lifecycle === SESSION_LIFECYCLE.SIMULATION_FAULT) {
      return false;
    }
    return true;
  }

  function dispatchHost(type, payload = {}) {
    assertLive();
    const snap = session.getSnapshot();
    return session.dispatch(
      createCommandEnvelope({
        commandId: `bridge_${type}_${snap.stateVersion}_${Math.random().toString(36).slice(2, 8)}`,
        type,
        expectedStateVersion: snap.stateVersion,
        payload
      }),
      { actorId: 'host', allowSystem: true, adapter: 'presentation-bridge' }
    );
  }

  /** Coin-flip result → breakerSeat on START_MATCH / START_NEXT_GAME */
  function applyCoinFlipBreaker(breakerSeat) {
    assertLive();
    const snap = session.getSnapshot();
    if (snap.lifecycle === SESSION_LIFECYCLE.READY
      || snap.lifecycle === SESSION_LIFECYCLE.CLOSED
      || snap.lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE) {
      return dispatchHost(COMMAND_TYPES.START_MATCH, { breakerSeat: Number(breakerSeat) || 1 });
    }
    if (snap.lifecycle === SESSION_LIFECYCLE.GAME_COMPLETE) {
      return dispatchHost(COMMAND_TYPES.START_NEXT_GAME, { breakerSeat: Number(breakerSeat) || 1 });
    }
    return { ok: false, reason: 'invalid-lifecycle', errors: [snap.lifecycle] };
  }

  function requestPlayAgainNextGame(payload = {}) {
    assertLive();
    const snap = session.getSnapshot();
    // Clinched / finished singles are MATCH_COMPLETE — need a new match, not START_NEXT_GAME.
    if (
      snap.lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE
      || snap.lifecycle === SESSION_LIFECYCLE.CLOSED
      || snap.lifecycle === SESSION_LIFECYCLE.READY
      || snap.match?.complete
    ) {
      return dispatchHost(COMMAND_TYPES.START_MATCH, {
        breakerSeat: Number(payload.breakerSeat) === 2 ? 2 : 1
      });
    }
    return dispatchHost(COMMAND_TYPES.START_NEXT_GAME, payload);
  }

  function requestLocalRestart(payload = {}) {
    assertLive();
    return dispatchHost(COMMAND_TYPES.AUTHORIZE_LOCAL_RESTART, payload);
  }

  function ackFault(kind = 'settlement') {
    assertLive();
    const type = kind === 'simulation'
      ? COMMAND_TYPES.ACK_SIMULATION_FAULT
      : COMMAND_TYPES.ACK_SETTLEMENT_FAULT;
    return dispatchHost(type, {});
  }

  function previewBih(x, y, region) {
    assertLive();
    const snap = session.getSnapshot();
    return previewCuePlacement({
      table: snap.table,
      x,
      y,
      region: region || snap.table?.cueBall?.region || 'anywhere'
    });
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    generation += 1;
    scheduler.dispose();
    // Cancel in-flight AI presentation work, but do NOT dispose parent-owned
    // adapters — StrictMode remounts would permanently kill shared adapters.
    if (aiAdapter && typeof aiAdapter.cancelPending === 'function') {
      try {
        aiAdapter.cancelPending();
      } catch {
        /* ignore */
      }
    }
    while (unsubs.length) {
      try {
        unsubs.pop()();
      } catch {
        /* ignore */
      }
    }
  }

  return {
    version: PRESENTATION_BRIDGE_VERSION,
    productionWiring: 'isolated-until-4f3',
    sessionId: session.getSnapshot().sessionId,
    setHandlers,
    getRenderProjection: getRender,
    getGameplayProjection: getGameplay,
    previewCuePlacement: previewBih,
    human: humanAdapter,
    ai: aiAdapter,
    canAiAct: () => {
      const ok = canAiAct();
      return { ok, reason: ok ? null : (aiBlockedReason || 'gated') };
    },
    applyCoinFlipBreaker,
    requestPlayAgainNextGame,
    requestLocalRestart,
    ackFault,
    /** Test/harness: force start animation if already in flight */
    startAnimation: () => {
      assertLive();
      return scheduler.start();
    },
    stopAnimation: () => scheduler.stop(),
    isAnimating: () => scheduler.isRunning(),
    dispose,
    isDisposed: () => disposed,
    /** Generation bumps on dispose — remounts must create a new bridge */
    generation: myGen
  };
}
