/**
 * Phase 6 — browser local persistence (outside GameSession authority).
 * Multiple resumable matches per discipline (cap) + one last-completed for replay.
 */
import {
  LOCAL_ACTIVE_MATCH_KEY,
  LOCAL_ACTIVE_MATCHES_KEY,
  LOCAL_REPLAY_MATCH_KEY,
  MAX_ACTIVE_SAVES_PER_DISCIPLINE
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

function emptyShelf() {
  return { version: 7, byDiscipline: {} };
}

export function checkpointIdentity(checkpoint) {
  const a = checkpoint?.authority || {};
  return {
    sessionId: a.sessionId || null,
    matchId: a.match?.matchId || null,
    discipline: a.discipline || null
  };
}

function sameIdentity(checkpoint, selector = {}) {
  const id = checkpointIdentity(checkpoint);
  if (selector.sessionId) {
    if (id.sessionId !== selector.sessionId) return false;
    if (selector.matchId != null && selector.matchId !== '') {
      return id.matchId === selector.matchId;
    }
    return true;
  }
  if (selector.discipline) {
    return id.discipline === selector.discipline;
  }
  return false;
}

function sortNewestFirst(list) {
  return [...list].sort((a, b) => (Number(b.savedAt) || 0) - (Number(a.savedAt) || 0));
}

function pruneNonResumable(list) {
  return list.filter((cp) => {
    const v = validateAuthorityCheckpoint(cp);
    return v.ok && isResumableActiveCheckpoint(v.checkpoint);
  });
}

function readShelfRaw() {
  const read = readJson(LOCAL_ACTIVE_MATCHES_KEY);
  if (!read.ok) return emptyShelf();
  const value = read.value;
  if (!value || typeof value !== 'object' || value.version !== 7) return emptyShelf();
  const byDiscipline = value.byDiscipline && typeof value.byDiscipline === 'object'
    ? value.byDiscipline
    : {};
  return { version: 7, byDiscipline: { ...byDiscipline } };
}

function writeShelf(shelf) {
  const cleaned = { version: 7, byDiscipline: {} };
  for (const [discipline, list] of Object.entries(shelf.byDiscipline || {})) {
    const next = pruneNonResumable(Array.isArray(list) ? list : []);
    if (next.length) cleaned.byDiscipline[discipline] = sortNewestFirst(next);
  }
  return writeJson(LOCAL_ACTIVE_MATCHES_KEY, cleaned);
}

/**
 * One-time: fold legacy single-slot v6 save into the v7 shelf.
 */
function migrateV6IntoShelf(shelf) {
  const legacy = readJson(LOCAL_ACTIVE_MATCH_KEY);
  if (!legacy.ok) return shelf;
  const validated = validateAuthorityCheckpoint(legacy.value);
  if (!validated.ok || !isResumableActiveCheckpoint(validated.checkpoint)) {
    removeKey(LOCAL_ACTIVE_MATCH_KEY);
    return shelf;
  }
  const discipline = validated.checkpoint.authority.discipline;
  if (!discipline) {
    removeKey(LOCAL_ACTIVE_MATCH_KEY);
    return shelf;
  }
  const list = Array.isArray(shelf.byDiscipline[discipline])
    ? [...shelf.byDiscipline[discipline]]
    : [];
  const id = checkpointIdentity(validated.checkpoint);
  const already = list.some((cp) => {
    const other = checkpointIdentity(cp);
    return other.sessionId === id.sessionId && other.matchId === id.matchId;
  });
  if (!already) {
    list.unshift(validated.checkpoint);
    shelf.byDiscipline[discipline] = sortNewestFirst(list)
      .slice(0, MAX_ACTIVE_SAVES_PER_DISCIPLINE);
  }
  writeShelf(shelf);
  removeKey(LOCAL_ACTIVE_MATCH_KEY);
  return shelf;
}

function loadShelf() {
  let shelf = readShelfRaw();
  shelf = migrateV6IntoShelf(shelf);
  return shelf;
}

/**
 * @param {string} [discipline]
 * @returns {{ ok: true, summaries: object[] } | { ok: false, reason: string }}
 */
export function listActiveMatchSummaries(discipline) {
  const shelf = loadShelf();
  const disciplines = discipline
    ? [discipline]
    : Object.keys(shelf.byDiscipline);
  const summaries = [];
  for (const d of disciplines) {
    const list = shelf.byDiscipline[d] || [];
    for (const cp of list) {
      const summary = summarizeCheckpoint(cp);
      if (summary.ok) {
        summaries.push({
          ...summary,
          sessionId: cp.authority?.sessionId || null,
          matchId: cp.authority?.match?.matchId || null
        });
      }
    }
  }
  summaries.sort((a, b) => (Number(b.savedAt) || 0) - (Number(a.savedAt) || 0));
  return { ok: true, summaries };
}

/**
 * @returns {Record<string, object[]>}
 */
export function listActiveMatchSummariesByDiscipline() {
  const shelf = loadShelf();
  const out = {};
  for (const [discipline, list] of Object.entries(shelf.byDiscipline || {})) {
    out[discipline] = [];
    for (const cp of list) {
      const summary = summarizeCheckpoint(cp);
      if (summary.ok) {
        out[discipline].push({
          ...summary,
          sessionId: cp.authority?.sessionId || null,
          matchId: cp.authority?.match?.matchId || null
        });
      }
    }
  }
  return out;
}

/**
 * Load one active save. Prefer { sessionId, matchId }; else most recent overall / for discipline.
 * @param {{ sessionId?: string, matchId?: string, discipline?: string }} [selector]
 */
export function loadActiveMatchSave(selector = {}) {
  const shelf = loadShelf();
  if (selector.sessionId) {
    for (const list of Object.values(shelf.byDiscipline)) {
      for (const cp of list || []) {
        if (sameIdentity(cp, selector)) {
          const validated = validateAuthorityCheckpoint(cp);
          if (!validated.ok) {
            return {
              ok: false,
              reason: validated.reason,
              errors: validated.errors,
              discardSuggested: true
            };
          }
          if (!isResumableActiveCheckpoint(validated.checkpoint)) {
            clearActiveMatchSave(selector);
            return {
              ok: false,
              reason: 'not-resumable',
              errors: ['finished-match-not-active'],
              discardSuggested: true
            };
          }
          return { ok: true, checkpoint: validated.checkpoint };
        }
      }
    }
    return { ok: false, reason: 'empty', errors: ['no-save'] };
  }

  const discipline = selector.discipline;
  const pool = discipline
    ? (shelf.byDiscipline[discipline] || [])
    : Object.values(shelf.byDiscipline).flat();
  const sorted = sortNewestFirst(pool);
  for (const cp of sorted) {
    const validated = validateAuthorityCheckpoint(cp);
    if (validated.ok && isResumableActiveCheckpoint(validated.checkpoint)) {
      return { ok: true, checkpoint: validated.checkpoint };
    }
  }
  return { ok: false, reason: 'empty', errors: ['no-save'] };
}

/**
 * Most recent active summary (any game), or filter by discipline.
 * @param {string} [discipline]
 */
export function peekActiveMatchSummary(discipline) {
  const listed = listActiveMatchSummaries(discipline);
  if (!listed.ok || !listed.summaries.length) {
    return { ok: false, reason: 'empty', errors: ['no-save'] };
  }
  return listed.summaries[0];
}

/**
 * How many saves a discipline already has (after prune).
 * @param {string} discipline
 */
export function countActiveSavesForDiscipline(discipline) {
  if (!discipline) return 0;
  const shelf = loadShelf();
  return (shelf.byDiscipline[discipline] || []).length;
}

/**
 * Upsert a checkpoint into its discipline list.
 * @param {object} checkpoint
 * @param {{ replaceOldestIfFull?: boolean }} [opts]
 */
export function saveActiveMatch(checkpoint, opts = {}) {
  const validated = validateAuthorityCheckpoint(checkpoint);
  if (!validated.ok) return validated;
  if (!isResumableActiveCheckpoint(validated.checkpoint)) {
    return { ok: false, reason: 'not-resumable', errors: ['finished-match-not-active'] };
  }
  const replaceIfFull = Boolean(opts.replaceOldestIfFull || opts.replace);
  const discipline = validated.checkpoint.authority.discipline;
  const id = checkpointIdentity(validated.checkpoint);
  const shelf = loadShelf();
  let list = Array.isArray(shelf.byDiscipline[discipline])
    ? [...shelf.byDiscipline[discipline]]
    : [];
  const idx = list.findIndex((cp) => {
    const other = checkpointIdentity(cp);
    return other.sessionId === id.sessionId && other.matchId === id.matchId;
  });
  if (idx >= 0) {
    list[idx] = validated.checkpoint;
  } else if (list.length >= MAX_ACTIVE_SAVES_PER_DISCIPLINE) {
    if (replaceIfFull) {
      list = sortNewestFirst(list);
      list.pop();
      list.unshift(validated.checkpoint);
    } else {
      return {
        ok: false,
        reason: 'discipline-save-full',
        errors: ['confirm-replace-oldest'],
        discipline,
        max: MAX_ACTIVE_SAVES_PER_DISCIPLINE,
        existingSummaries: list.map((cp) => summarizeCheckpoint(cp)).filter((s) => s.ok)
      };
    }
  } else {
    list.unshift(validated.checkpoint);
  }
  shelf.byDiscipline[discipline] = sortNewestFirst(list)
    .slice(0, MAX_ACTIVE_SAVES_PER_DISCIPLINE);
  const wrote = writeShelf(shelf);
  if (!wrote.ok) return wrote;
  return {
    ok: true,
    summary: {
      ...summarizeCheckpoint(validated.checkpoint),
      sessionId: id.sessionId,
      matchId: id.matchId
    }
  };
}

/** Autosave — upsert current session; if at cap for a *new* session, drop oldest. */
export function autosaveActiveMatch(checkpoint) {
  return saveActiveMatch(checkpoint, { replaceOldestIfFull: true });
}

/**
 * Remove one save (by session/match) or all saves for a discipline.
 * @param {{ sessionId?: string, matchId?: string, discipline?: string, all?: boolean }} [selector]
 */
export function clearActiveMatchSave(selector = {}) {
  const shelf = loadShelf();
  const wipeAll = !selector
    || selector === true
    || selector.all
    || (typeof selector === 'object'
      && !selector.sessionId
      && !selector.discipline
      && !selector.matchId);
  if (wipeAll) {
    removeKey(LOCAL_ACTIVE_MATCHES_KEY);
    removeKey(LOCAL_ACTIVE_MATCH_KEY);
    return { ok: true };
  }
  if (selector.sessionId) {
    let changed = false;
    for (const [discipline, list] of Object.entries(shelf.byDiscipline)) {
      const next = (list || []).filter((cp) => !sameIdentity(cp, selector));
      if (next.length !== (list || []).length) {
        changed = true;
        if (next.length) shelf.byDiscipline[discipline] = next;
        else delete shelf.byDiscipline[discipline];
      }
    }
    if (!changed) return { ok: true, cleared: false };
    return writeShelf(shelf);
  }
  if (selector.discipline) {
    if (!shelf.byDiscipline[selector.discipline]) return { ok: true, cleared: false };
    delete shelf.byDiscipline[selector.discipline];
    return writeShelf(shelf);
  }
  return { ok: false, reason: 'selector-required', errors: ['sessionId-or-discipline'] };
}

/** Clear the active save that matches a live session snapshot (or checkpoint). */
export function clearActiveMatchSaveForSession(source) {
  const authority = source?.authority || source;
  const sessionId = authority?.sessionId || null;
  if (!sessionId) return { ok: false, reason: 'missing-sessionId' };
  return clearActiveMatchSave({
    sessionId,
    matchId: authority?.match?.matchId || null
  });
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
    activeKey: LOCAL_ACTIVE_MATCHES_KEY,
    legacyActiveKey: LOCAL_ACTIVE_MATCH_KEY,
    replayKey: LOCAL_REPLAY_MATCH_KEY,
    maxPerDiscipline: MAX_ACTIVE_SAVES_PER_DISCIPLINE
  };
}
