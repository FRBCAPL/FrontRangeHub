/**
 * Remembers the private table this tab is seated at, so a refresh goes straight
 * back to it (the server holds the seat during the reconnect window).
 * sessionStorage: per tab, survives reload, gone when the tab closes.
 */
const KEY = 'frph-play-pool-mp-active-room';

export function readActiveOnlineRoom() {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.roomId ? parsed : null;
  } catch {
    return null;
  }
}

export function saveActiveOnlineRoom({ roomId, discipline = null }) {
  if (!roomId) return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ roomId, discipline, at: Date.now() }));
  } catch {
    /* private mode */
  }
}

export function clearActiveOnlineRoom() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
}
