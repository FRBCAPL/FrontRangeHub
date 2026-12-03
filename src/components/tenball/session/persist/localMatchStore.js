/**
 * Phase 6 — browser local persistence (outside GameSession authority).
 * One active resumable match + one last-completed for simple replay.
 */
import {
  LOCAL_ACTIVE_MATCH_KEY,
  LOCAL_REPLAY_MATCH_KEY
} from './snapshotVersion.js';
import {
  validateAuthorityCheckpoint,
  summarizeCheckpoint,
  isResumableActiveCheckpoint
} from './sessionSnapshot.js';

function storageAvailable() {
  try {
    if (typeof localStorage === 'undefined') return false;
    const k = '__pp_persist_probe__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

function readJson(key) {
  if (!storageAvailable()) {
    return { ok: false, reason: 'storage-unavailable', errors: ['localStorage'] };
  }
  try {
    const raw = localStorage.getItem(key);
    if (raw == null || raw === '') {
      return { ok: false, reason: 'empty', errors: ['no-save'] };
    }
    return { ok: true, value: JSON.parse(raw) };
  } catch (err) {
    return {
      ok: false,
      reason: 'corrupt-json',
      errors: [err?.message || 'parse-failed']
    };
  }
}

function writeJson(key, value) {
  if (!storageAvailable()) {
    return { ok: false, reason: 'storage-unavailable', errors: ['localStorage'] };
  }
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return { ok: true };
  } catch (err) {
    const quota = err && (err.name === 'QuotaExceededError' || err.code === 22);
    return {
      ok: false,
      reason: quota ? 'storage-quota' : 'storage-write-failed',
      errors: [err?.message || 'write-failed']
    };
  }
}

function removeKey(key) {
  if (!storageAvailable()) return { ok: false, reason: 'storage-unavailable' };
  try {
    localStorage.removeItem(key);
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: 'storage-remove-failed', errors: [err?.message] };
  }
}

export function loadActiveMatchSave() {
  const read = readJson(LOCAL_ACTIVE_MATCH_KEY);
  if (!read.ok) return read;
  const validated = validateAuthorityCheckpoint(read.value);
  if (!validated.ok) {
    return {
      ok: false,
      reason: validated.reason,
      errors: validated.errors,
      discardSuggested: true
    };
  }
  // Stale completed singles / clinched matches must not resume.
  if (!isResumableActiveCheckpoint(validated.checkpoint)) {
    removeKey(LOCAL_ACTIVE_MATCH_KEY);
    return {
      ok: false,
      reason: 'not-resumable',
      errors: ['finished-match-not-active'],
      discardSuggested: true
    };
  }
  return { ok: true, checkpoint: validated.checkpoint };
}

export function peekActiveMatchSummary() {
  const loaded = loadActiveMatchSave();
  if (!loaded.ok) {
    return { ok: false, reason: loaded.reason, errors: loaded.errors };
  }
  return summarizeCheckpoint(loaded.checkpoint);
}

/**
 * @param {object} checkpoint — validated authority checkpoint
 * @param {{ replace?: boolean }} [opts]
 */
export function saveActiveMatch(checkpoint, opts = {}) {
  const validated = validateAuthorityCheckpoint(checkpoint);
  if (!validated.ok) return validated;
  if (!opts.replace) {
    const existing = loadActiveMatchSave();
    if (existing.ok) {
      const same = existing.checkpoint.authority?.sessionId
        === validated.checkpoint.authority?.sessionId
        && existing.checkpoint.authority?.match?.matchId
        === validated.checkpoint.authority?.match?.matchId;
      if (!same) {
        return {
          ok: false,
          reason: 'active-save-exists',
          errors: ['confirm-replace-required'],
          existingSummary: summarizeCheckpoint(existing.checkpoint)
        };
      }
    }
  }
  return writeJson(LOCAL_ACTIVE_MATCH_KEY, validated.checkpoint);
}

/** Autosave path — always replace same-slot active match (same session/match or force). */
export function autosaveActiveMatch(checkpoint) {
  const validated = validateAuthorityCheckpoint(checkpoint);
  if (!validated.ok) return validated;
  return writeJson(LOCAL_ACTIVE_MATCH_KEY, validated.checkpoint);
}

export function clearActiveMatchSave() {
  return removeKey(LOCAL_ACTIVE_MATCH_KEY);
}

export function loadReplayMatchSave() {
  const read = readJson(LOCAL_REPLAY_MATCH_KEY);
  if (!read.ok) return read;
  const validated = validateAuthorityCheckpoint(read.value);
  if (!validated.ok) {
    return {
      ok: false,
      reason: validated.reason,
      errors: validated.errors,
      discardSuggested: true
    };
  }
  return { ok: true, checkpoint: validated.checkpoint };
}

export function peekReplayMatchSummary() {
  const loaded = loadReplayMatchSave();
  if (!loaded.ok) {
    return { ok: false, reason: loaded.reason, errors: loaded.errors };
  }
  return summarizeCheckpoint(loaded.checkpoint);
}

export function saveReplayMatch(checkpoint) {
  const validated = validateAuthorityCheckpoint(checkpoint);
  if (!validated.ok) return validated;
  return writeJson(LOCAL_REPLAY_MATCH_KEY, validated.checkpoint);
}

export function clearReplayMatchSave() {
  return removeKey(LOCAL_REPLAY_MATCH_KEY);
}

export function describeLocalPersistSupport() {
  return {
    available: storageAvailable(),
    activeKey: LOCAL_ACTIVE_MATCH_KEY,
    replayKey: LOCAL_REPLAY_MATCH_KEY
  };
}
