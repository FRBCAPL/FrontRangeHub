/**
 * Saved private online matches kept in this browser.
 *
 * Each copy is signed by the match server. The server checks the signature when
 * a player resumes, so a changed copy is rejected. Both players keep a copy,
 * and both bring it back to continue the match.
 */
const KEY = 'frph-play-pool-mp-saved-private-matches';
export const SAVED_PRIVATE_MATCHES_EVENT = 'play-pool-saved-private-matches';

function readAll() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((item) => item?.roomId && item?.token) : [];
  } catch {
    return [];
  }
}

function writeAll(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    return false;
  }
  try {
    window.dispatchEvent(new Event(SAVED_PRIVATE_MATCHES_EVENT));
  } catch {
    /* non-browser */
  }
  return true;
}

/** Read the description inside a signed copy for display. The server verifies it. */
export function readSavedMatchToken(token) {
  try {
    const body = String(token || '').split('.')[0];
    const base64 = body.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

export function storeSavedPrivateMatch(token) {
  const payload = readSavedMatchToken(token);
  if (!payload?.roomId) return { ok: false, reason: 'invalid-saved-match' };
  const authority = payload.checkpoint?.authority || {};
  const entry = {
    roomId: payload.roomId,
    saveId: payload.saveId || null,
    token,
    discipline: payload.discipline,
    matchFormat: payload.matchFormat || null,
    players: (payload.seats || []).map((s) => s.displayName || `Player ${s.seat}`),
    playerIds: (payload.seats || []).map((s) => s.userId),
    wins: authority.match?.wins || null,
    stateVersion: Number(authority.stateVersion) || 0,
    savedAt: Number(payload.savedAt) || Date.now()
  };
  const list = readAll();
  const existing = list.find((item) => item.roomId === entry.roomId);
  // A delayed older update must not replace a newer position.
  if (existing && existing.stateVersion > entry.stateVersion && existing.saveId === entry.saveId) {
    return { ok: true, kept: 'newer' };
  }
  const next = [entry, ...list.filter((item) => item.roomId !== entry.roomId)].slice(0, 20);
  if (!writeAll(next)) return { ok: false, reason: 'storage-unavailable' };
  try {
    if (!localStorage.getItem(KEY)?.includes(entry.roomId)) return { ok: false, reason: 'storage-unavailable' };
  } catch {
    return { ok: false, reason: 'storage-unavailable' };
  }
  return { ok: true, entry };
}

export function removeSavedPrivateMatch(roomId) {
  if (!roomId) return;
  const list = readAll();
  if (!list.some((item) => item.roomId === roomId)) return;
  writeAll(list.filter((item) => item.roomId !== roomId));
}

/** Saved matches that include this player. */
export function listSavedPrivateMatches(userId) {
  const list = readAll();
  if (!userId) return list;
  return list.filter((item) => !Array.isArray(item.playerIds) || item.playerIds.includes(userId));
}
