/**
 * Phase 6 — autosave at stable authority commits (not every physics frame).
 * Storage I/O stays outside GameSession; this adapter only observes events.
 *
 * Active slot = unfinished play worth resuming (mid-rack, or race/best-of between games).
 * Completed singles and clinched matches go to replay (when saved) and clear active.
 */
import { SESSION_EVENT_TYPES, SESSION_LIFECYCLE } from '../contracts.js';
import { exportAuthorityCheckpoint, isResumableActiveCheckpoint } from './sessionSnapshot.js';
import {
  autosaveActiveMatch,
  saveReplayMatch,
  clearActiveMatchSaveForSession
} from './localMatchStore.js';
import { isStableLifecycle } from './snapshotVersion.js';

const AUTOSAVE_EVENTS = new Set([
  SESSION_EVENT_TYPES.STATE_COMMITTED,
  SESSION_EVENT_TYPES.SETTLEMENT_COMMITTED,
  SESSION_EVENT_TYPES.DECISION_RESOLVED,
  SESSION_EVENT_TYPES.GAME_COMPLETE,
  SESSION_EVENT_TYPES.MATCH_COMPLETE,
  SESSION_EVENT_TYPES.GAME_STARTED,
  SESSION_EVENT_TYPES.NEXT_GAME_STARTED
]);

function clearCurrent(session, checkpoint) {
  if (checkpoint) return clearActiveMatchSaveForSession(checkpoint);
  const snap = typeof session.getSnapshot === 'function' ? session.getSnapshot() : null;
  if (snap?.sessionId) return clearActiveMatchSaveForSession(snap);
  return { ok: false, reason: 'missing-sessionId' };
}

/**
 * @param {object} args
 * @param {object} args.session
 * @param {() => object|null} [args.getPresentation] names / vsComputer / lessonOn
 * @param {boolean} [args.enabled=true]
 */
export function attachAutosave({
  session,
  getPresentation = null,
  enabled = true
} = {}) {
  if (!session || typeof session.subscribe !== 'function') {
    throw new Error('attachAutosave requires a session');
  }
  let active = enabled !== false;
  let lastError = null;

  function capture(extra = {}) {
    if (!active) return { ok: false, reason: 'autosave-disabled' };
    const life = typeof session.getLifecycle === 'function'
      ? session.getLifecycle()
      : session.getSnapshot()?.lifecycle;
    if (!isStableLifecycle(life)) {
      return { ok: false, reason: 'unstable-lifecycle', lifecycle: life };
    }
    const presentation = typeof getPresentation === 'function'
      ? getPresentation()
      : null;
    const exported = exportAuthorityCheckpoint(session, {
      presentation: presentation || undefined
    });
    if (!exported.ok) return exported;
    return { ok: true, checkpoint: exported.checkpoint, ...extra };
  }

  function persistActive() {
    const cap = capture();
    if (!cap.ok) {
      lastError = cap;
      return cap;
    }
    // Never keep finished singles / clinched matches in the resume slot.
    if (!isResumableActiveCheckpoint(cap.checkpoint)) {
      clearCurrent(session, cap.checkpoint);
      lastError = null;
      return { ok: true, cleared: true, reason: 'not-resumable' };
    }
    const wrote = autosaveActiveMatch(cap.checkpoint);
    lastError = wrote.ok ? null : wrote;
    return wrote;
  }

  const unsub = session.subscribe((ev) => {
    if (!active || !ev?.type) return;
    if (!AUTOSAVE_EVENTS.has(ev.type)) return;
    // Never autosave from a replay session.
    if (session.isReplaySession?.()) return;
    if (ev.type === SESSION_EVENT_TYPES.MATCH_COMPLETE) {
      const cap = capture({ forReplay: true });
      if (cap.ok) {
        saveReplayMatch(cap.checkpoint);
        clearCurrent(session, cap.checkpoint);
      } else {
        clearCurrent(session);
      }
      lastError = cap.ok ? null : cap;
      return;
    }
    // Finished single: GAME_COMPLETE often precedes MATCH_COMPLETE; clear early
    // so decline-play-again never leaves a stale "saved match".
    if (ev.type === SESSION_EVENT_TYPES.GAME_COMPLETE) {
      const snap = typeof session.getSnapshot === 'function' ? session.getSnapshot() : null;
      const type = snap?.matchFormat?.type || 'single';
      const life = typeof session.getLifecycle === 'function'
        ? session.getLifecycle()
        : snap?.lifecycle;
      if (type === 'single'
        || life === SESSION_LIFECYCLE.MATCH_COMPLETE
        || snap?.match?.complete) {
        clearCurrent(session, snap);
        lastError = null;
        return;
      }
    }
    persistActive();
  });

  return {
    kind: 'autosave',
    enable: () => { active = true; },
    disable: () => { active = false; },
    isEnabled: () => active,
    forceSave: persistActive,
    getLastError: () => lastError,
    dispose: () => {
      active = false;
      try { unsub(); } catch { /* ignore */ }
    }
  };
}
