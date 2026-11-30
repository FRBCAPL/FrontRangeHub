/**
 * Phase 4F.3 — one GameSession + adapters + presentation bridge per match.
 * Host UI consumes projections/events; must not run legacy settle/physics.
 */
import {
  createLocalPlaySession,
  createHumanLocalAdapter,
  createAiPlayerAdapter
} from '../adapters/index.js';
import { createPresentationBridge } from '../bridge/index.js';
import { SHIPPING_LOCAL_PROFILE } from '../shotPolicyBoundary.js';
import { COMMAND_TYPES, createCommandEnvelope, SESSION_LIFECYCLE } from '../contracts.js';

export const SESSION_MATCH_RUNTIME_VERSION = '4f.3';

/**
 * @param {object} args
 * @param {string} args.discipline  eightball|nineball|tenball|onepocket
 * @param {boolean} args.vsComputer
 * @param {object} [args.matchFormat]
 * @param {number} [args.breakerSeat=1]
 * @param {object} [args.names]
 * @param {(proj: object) => void} [args.onGameplay]
 * @param {(proj: object|null) => void} [args.onRender]
 * @param {(plan: object) => void} [args.onPresentation]
 * @param {boolean} [args.autoStartMatch=true]
 */
export function createSessionMatchRuntime({
  discipline,
  vsComputer,
  matchFormat = null,
  breakerSeat = 1,
  names = {},
  onGameplay = null,
  onRender = null,
  onPresentation = null,
  autoStartMatch = true,
  thinkDelayMs = 700
} = {}) {
  if (!discipline) throw new Error('createSessionMatchRuntime requires discipline');

  const players = [
    { id: 'p1', seat: 1, controller: 'human' },
    { id: 'p2', seat: 2, controller: vsComputer ? 'computer' : 'human' }
  ];

  const session = createLocalPlaySession({
    discipline,
    players,
    matchFormat: matchFormat || undefined,
    policyProfile: SHIPPING_LOCAL_PROFILE
  });

  const human = createHumanLocalAdapter({ session, playerId: 'p1', seat: 1 });
  const human2 = vsComputer
    ? null
    : createHumanLocalAdapter({ session, playerId: 'p2', seat: 2 });
  const ai = vsComputer
    ? createAiPlayerAdapter({
      session,
      playerId: 'p2',
      seat: 2,
      thinkDelayMs
    })
    : null;

  const bridge = createPresentationBridge({
    session,
    humanAdapter: human,
    aiAdapter: ai,
    names,
    onGameplay,
    onRender,
    onPresentation
  });

  let started = false;
  let disposed = false;

  function startMatch(seat = breakerSeat) {
    if (disposed) return { ok: false, reason: 'disposed' };
    const snap = session.getSnapshot();
    if (snap.lifecycle !== SESSION_LIFECYCLE.READY
      && snap.lifecycle !== SESSION_LIFECYCLE.CLOSED
      && snap.lifecycle !== SESSION_LIFECYCLE.MATCH_COMPLETE) {
      // Already running — do not restart mid-match.
      return { ok: true, already: true, lifecycle: snap.lifecycle };
    }
    const r = session.dispatch(
      createCommandEnvelope({
        commandId: `runtime_start_${Date.now()}`,
        type: COMMAND_TYPES.START_MATCH,
        expectedStateVersion: snap.stateVersion,
        payload: { breakerSeat: Number(seat) === 2 ? 2 : 1 }
      }),
      { actorId: 'host', allowSystem: true, adapter: 'session-match-runtime' }
    );
    started = r.ok;
    if (r.ok && ai && typeof ai.setAutoPlay === 'function') {
      ai.setAutoPlay(true);
    }
    return r;
  }

  if (autoStartMatch) {
    startMatch(breakerSeat);
  }

  function humanForSeat(seat) {
    const s = Number(seat) === 2 ? 2 : 1;
    if (s === 2 && human2) return human2;
    return human;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    try {
      if (ai && typeof ai.setAutoPlay === 'function') ai.setAutoPlay(false);
    } catch { /* ignore */ }
    try {
      if (ai && typeof ai.cancelPending === 'function') ai.cancelPending();
    } catch { /* ignore */ }
    try {
      bridge.dispose();
    } catch { /* ignore */ }
    try {
      human.dispose();
    } catch { /* ignore */ }
    try {
      human2?.dispose?.();
    } catch { /* ignore */ }
    try {
      ai?.dispose?.();
    } catch { /* ignore */ }
    // Session has no public dispose; adapters/bridge teardown is sufficient.
  }

  return {
    version: SESSION_MATCH_RUNTIME_VERSION,
    engineMode: 'session',
    session,
    human,
    human2,
    ai,
    bridge,
    startMatch,
    humanForSeat,
    isStarted: () => started,
    isDisposed: () => disposed,
    dispose,
    getSnapshot: () => session.getSnapshot(),
    getAnimationOwnerId: () => session.getAnimationOwnerId?.() ?? null
  };
}
