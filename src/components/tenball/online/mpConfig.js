/**
 * Play Pool online multiplayer config.
 * Defaults to local play-pool-mp so the launcher can always open the lobby.
 */

const DEFAULT_MP_HTTP = 'http://127.0.0.1:3091';

export function getPlayPoolMpHttpUrl() {
  const raw = import.meta.env?.VITE_PLAY_POOL_MP_URL;
  if (raw && typeof raw === 'string' && raw.trim()) {
    return raw.trim().replace(/\/$/, '');
  }
  return DEFAULT_MP_HTTP;
}

export function getPlayPoolMpWsUrl(token) {
  const http = getPlayPoolMpHttpUrl();
  if (!http) return null;
  const wsBase = http.replace(/^http/i, 'ws');
  const q = encodeURIComponent(token || '');
  return `${wsBase}/ws?token=${q}`;
}

/** Always true for now — lobby is on the Play Pool launcher. */
export function isPlayPoolOnlineEnabled() {
  return true;
}
