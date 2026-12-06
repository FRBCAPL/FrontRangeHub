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
import { attachAutosave } from '../persist/attachAutosave.js';
import { createSessionFromCheckpoint } from '../persist/hydrateSession.js';
import { createShotReplayPlayer } from '../persist/shotReplayPlayer.js';

export const SESSION_MATCH_RUNTIME_VERSION = '4f.3';
export const SESSION_MATCH_REGISTRY_VERSION = '4f.3';

/** @type {Map<string, { runtime: object }>} */
const mounts = new Map();

/**
 * Keep one runtime alive across React remounts (HMR / App refresh).
 * @param {string} mountKey
 * @param {() => object} factory
 * @returns {{ runtime: object, created: boolean }}
 */
export function acquireSessionMount(mountKey, factory, expectedDiscipline = null) {
  if (!mountKey) {
    throw new Error('acquireSessionMount requires mountKey');
  }
  const existing = mounts.get(mountKey);
  if (existing?.runtime && !existing.runtime.isDisposed?.()) {
    // Never reattach an 8-Ball session under a 9-Ball (etc.) mount — wrong rack.
    if (expectedDiscipline) {
      let liveDiscipline = null;
      try {
        liveDiscipline = existing.runtime.getSnapshot?.()?.discipline || null;
      } catch {
        liveDiscipline = null;
      }
      if (liveDiscipline && liveDiscipline !== expectedDiscipline) {
        try {
          existing.runtime.dispose?.();
        } catch {
          /* ignore */
        }
        mounts.delete(mountKey);
      } else {
        return { runtime: existing.runtime, created: false };
      }
    } else {
      return { runtime: existing.runtime, created: false };
    }
  }
  const runtime = factory();
  mounts.set(mountKey, { runtime });
  return { runtime, created: true };
}

/** Intentional end of a match mount (leave / cancel / new flip). */
export function releaseSessionMount(mountKey) {
  if (!mountKey) return false;
  const existing = mounts.get(mountKey);
  if (!existing) return false;
  mounts.delete(mountKey);
  try {
    existing.runtime?.dispose?.();
  } catch {
    /* ignore */
  }
  return true;
}

export function hasSessionMount(mountKey) {
  const existing = mounts.get(mountKey);
  return Boolean(existing?.runtime && !existing.runtime.isDisposed?.());
}

/** Test helper */
export function _resetSessionMountRegistryForTests() {
  for (const key of [...mounts.keys()]) {
    releaseSessionMount(key);
  }
}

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
  matchSeed = null,
  names = {},
  onGameplay = null,
  onRender = null,
  onPresentation = null,
  autoStartMatch = true,
  thinkDelayMs = 700,
  /** Phase 6 — restore from validated checkpoint (skips START_MATCH). */
  resumeCheckpoint = null,
  /** Phase 6 — isolated replay session (no AI autoplay, no autosave). */
  replayMode = false,
  /** Presentation metadata for autosave (names / vsComputer / lessonOn). */
  getPresentation = null,
  enableAutosave = true
} = {}) {
  if (!discipline && !resumeCheckpoint) {
    throw new Error('createSessionMatchRuntime requires discipline');
  }

  const players = [
    { id: 'p1', seat: 1, controller: 'human' },
    { id: 'p2', seat: 2, controller: vsComputer ? 'computer' : 'human' }
  ];

  let session;
  let restoredPresentation = null;
  if (resumeCheckpoint) {
    const hydrated = createSessionFromCheckpoint(resumeCheckpoint, {
      replayMode: replayMode === true
    });
    if (!hydrated.ok) {
      throw new Error(`resume-failed:${hydrated.reason || 'invalid-checkpoint'}`);
    }
    session = hydrated.session;
    restoredPresentation = hydrated.presentation;
    discipline = session.getSnapshot().discipline;
  } else {
    session = createLocalPlaySession({
      discipline,
      players,
      matchFormat: matchFormat || undefined,
      policyProfile: SHIPPING_LOCAL_PROFILE,
      ...(matchSeed != null ? { matchSeed } : {}),
      ...(replayMode ? { replayMode: true, suppressHistory: true } : {})
    });
  }

  const human = createHumanLocalAdapter({ session, playerId: 'p1', seat: 1 });
  const human2 = vsComputer
    ? null
    : createHumanLocalAdapter({ session, playerId: 'p2', seat: 2 });
  // Never arm live AI during isolated replay.
  const ai = (!replayMode && vsComputer)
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

  // Default gate: foul/win splash windows. Host reattach may wrap with turn-splash/tips.
  if (ai && typeof ai.setCanAct === 'function') {
    ai.setCanAct(() => {
      try {
        return Boolean(bridge.canAiAct?.()?.ok);
      } catch {
        return true;
      }
    });
  }

  let started = Boolean(resumeCheckpoint);
  let disposed = false;
  const autosave = (!replayMode && enableAutosave !== false)
    ? attachAutosave({
      session,
      getPresentation: typeof getPresentation === 'function'
        ? getPresentation
        : () => ({
          playerNames: names,
          vsComputer: Boolean(vsComputer),
          ...(restoredPresentation || {})
        }),
      enabled: true
    })
    : null;

  /** Sequential recorded-shot playback (isolated). Null when no history shots. */
  const shotReplay = (replayMode && resumeCheckpoint)
    ? (() => {
      const player = createShotReplayPlayer(resumeCheckpoint, { session });
      return player.ok ? player : null;
    })()
    : null;

  function startMatch(seat = breakerSeat) {
    if (disposed) return { ok: false, reason: 'disposed' };
    if (resumeCheckpoint) {
      return { ok: true, already: true, restored: true, lifecycle: session.getLifecycle() };
    }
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
    if (r.ok) {
      try { autosave?.forceSave?.(); } catch { /* isolate */ }
    }
    return r;
  }

  if (autoStartMatch && !resumeCheckpoint) {
    startMatch(breakerSeat);
  } else if (resumeCheckpoint && ai && typeof ai.setAutoPlay === 'function') {
    // Safe re-arm after restore — AI waits on presentation gate / turn checks.
    ai.setAutoPlay(true);
  }

  function humanForSeat(seat) {
    const s = Number(seat) === 2 ? 2 : 1;
    if (s === 2 && human2) return human2;
    return human;
  }

  function attachPresentation(handlers = {}) {
    if (disposed) return;
    if (typeof bridge.setHandlers === 'function') {
      bridge.setHandlers(handlers);
    }
    if (ai && typeof ai.setOnTelegraph === 'function') {
      ai.setOnTelegraph(
        typeof handlers.onAiTelegraph === 'function' ? handlers.onAiTelegraph : null
      );
    }
    // Push current authority into the newly mounted React shell.
    if (typeof handlers.onGameplay === 'function') {
      try {
        handlers.onGameplay(bridge.getGameplayProjection());
      } catch { /* isolate */ }
    }
    if (typeof handlers.onRender === 'function') {
      try {
        handlers.onRender(bridge.getRenderProjection());
      } catch { /* isolate */ }
    }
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
      autosave?.dispose?.();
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
    autosave,
    shotReplay,
    resumeCheckpoint: Boolean(resumeCheckpoint),
    replayMode: Boolean(replayMode),
    restoredPresentation,
    startMatch,
    humanForSeat,
    attachPresentation,
    isStarted: () => started,
    isDisposed: () => disposed,
    dispose,
    getSnapshot: () => session.getSnapshot(),
    getLifecycle: () => session.getLifecycle?.() ?? session.getSnapshot()?.lifecycle,
    getRenderProjection: () => bridge.getRenderProjection(),
    getAnimationOwnerId: () => session.getAnimationOwnerId?.() ?? null
  };
}
