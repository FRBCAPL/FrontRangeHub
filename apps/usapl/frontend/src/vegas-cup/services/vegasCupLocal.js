// Local copy on this computer: survives refresh, closed tabs, restarts and
// internet drops. `baseRevision` is the server revision the local state builds on.

const PREFIX = 'usapl-vegas-cup:event:';

export function localKey(eventId) {
  return `${PREFIX}${eventId}`;
}

export function readLocal(storage, eventId) {
  try {
    const raw = storage.getItem(localKey(eventId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeLocal(storage, eventId, entry) {
  try {
    storage.setItem(localKey(eventId), JSON.stringify({ ...entry, writtenAt: new Date().toISOString() }));
    return true;
  } catch {
    return false;
  }
}

export function clearLocal(storage, eventId) {
  try { storage.removeItem(localKey(eventId)); } catch { /* storage unavailable */ }
}

/**
 * Decides what to open: the server copy, or unsaved local changes.
 *  - 'server'        no unsaved local work (or it is already on the server)
 *  - 'local-newer'   local unsaved changes built on the current server revision
 *  - 'conflict'      local unsaved changes built on an older revision; server moved on
 */
export function compareLocal(serverRow, local) {
  if (!local || !local.dirty || !local.state) return { kind: 'server' };
  if (local.baseRevision === serverRow.revision) return { kind: 'local-newer', local };
  return { kind: 'conflict', local };
}
