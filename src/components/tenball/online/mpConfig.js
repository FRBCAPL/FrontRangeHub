/**
 * Play Pool online multiplayer config.
 * Defaults to local play-pool-mp so the launcher can always open the lobby.
 *
 * Live / production must set VITE_PLAY_POOL_MP_URL to a deployed play-pool-mp
 * HTTPS origin at build time — otherwise the browser tries 127.0.0.1 and fails.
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

export function isPlayPoolMpLocalhostUrl(url = getPlayPoolMpHttpUrl()) {
  return /127\.0\.0\.1|localhost/i.test(String(url || ''));
}

/** True when this page is not local but the MP URL still points at localhost. */
export function isPlayPoolMpMisconfiguredForHost() {
  if (typeof window === 'undefined') return false;
  const host = String(window.location.hostname || '');
  if (host === 'localhost' || host === '127.0.0.1') return false;
  return isPlayPoolMpLocalhostUrl();
}

export function friendlyPlayPoolMpError(err) {
  const raw = err?.message || String(err || 'connection-failed');
  if (isPlayPoolMpMisconfiguredForHost()) {
    return 'Online matches need a live match server. This site build still points at localhost — set VITE_PLAY_POOL_MP_URL when deploying, and run play-pool-mp.';
  }
  if (
    raw.includes('ws-closed-before-hello')
    || raw.includes('ws-hello-timeout')
    || raw.includes('Failed to fetch')
    || raw.includes('NetworkError')
  ) {
    return 'Could not reach the match server. Start play-pool-mp locally, or check Connection details below.';
  }
  return raw;
}

/** Always true for now — lobby is on the Play Pool launcher. */
export function isPlayPoolOnlineEnabled() {
  return true;
}
