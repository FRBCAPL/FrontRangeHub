/**
 * Explicit pause / save — keeps unfinished play in the active resume slot.
 * Only works at stable lifecycles (not mid-shot / settlement).
 */
import { isStableLifecycle } from './snapshotVersion.js';
import { isResumableActiveCheckpoint } from './sessionSnapshot.js';
import { peekActiveMatchSummary } from './localMatchStore.js';

/**
 * @param {object|null|undefined} runtime — session match runtime
 * @returns {{ ok: boolean, reason?: string, lifecycle?: string, summary?: object }}
 */
export function pauseAndSaveMatch(runtime) {
  if (!runtime || runtime.isDisposed?.()) {
    return { ok: false, reason: 'no-runtime' };
  }
  if (runtime.replayMode) {
    return { ok: false, reason: 'replay' };
  }
  const life = typeof runtime.getLifecycle === 'function'
    ? runtime.getLifecycle()
    : runtime.getSnapshot?.()?.lifecycle;
  if (!isStableLifecycle(life)) {
    return { ok: false, reason: 'unstable-lifecycle', lifecycle: life };
  }
  const autosave = runtime.autosave;
  if (!autosave || typeof autosave.forceSave !== 'function') {
    return { ok: false, reason: 'autosave-unavailable' };
  }
  const wrote = autosave.forceSave();
  if (!wrote?.ok) {
    return {
      ok: false,
      reason: wrote?.reason || 'save-failed',
      lifecycle: life,
      errors: wrote?.errors
    };
  }
  if (wrote.cleared || wrote.reason === 'not-resumable') {
    return { ok: false, reason: 'not-resumable', lifecycle: life };
  }
  const summary = peekActiveMatchSummary();
  if (!summary?.ok) {
    return { ok: false, reason: 'save-missing-after-write', lifecycle: life };
  }
  // Belt: refuse if store somehow kept a finished match.
  try {
    const snap = runtime.getSnapshot?.();
    const fakeCp = snap
      ? { authority: { lifecycle: snap.lifecycle, matchFormat: snap.matchFormat, match: snap.match } }
      : null;
    if (fakeCp && !isResumableActiveCheckpoint(fakeCp)) {
      return { ok: false, reason: 'not-resumable', lifecycle: life };
    }
  } catch { /* isolate */ }
  return { ok: true, lifecycle: life, summary };
}

export function pauseBlockedMessage(result) {
  if (!result || result.ok) return '';
  if (result.reason === 'unstable-lifecycle') {
    return 'Wait for the shot to finish, then save & pause.';
  }
  if (result.reason === 'not-resumable') {
    return 'This match is already finished — nothing to pause.';
  }
  if (result.reason === 'replay') {
    return 'Replay sessions cannot be paused.';
  }
  return 'Could not save the match right now. Try again in a moment.';
}
