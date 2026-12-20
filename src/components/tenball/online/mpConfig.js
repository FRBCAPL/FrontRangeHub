/**
 * Play Pool online multiplayer config.
 *
 * Local: defaults to http://127.0.0.1:3091 (override with VITE_PLAY_POOL_MP_URL).
 * Live: set VITE_PLAY_POOL_MP_URL at build time to the deployed HTTPS play-pool-mp origin.
 */

const DEFAULT_MP_HTTP = 'http://127.0.0.1:3091';
/** Production Render service (FrontRangeHub → services/play-pool-mp). */
const PRODUCTION_MP_HTTP = 'https://frph-play-pool-mp.onrender.com';

export function getPlayPoolMpHttpUrl() {
  const raw = import.meta.env?.VITE_PLAY_POOL_MP_URL;
  if (raw && typeof raw === 'string' && raw.trim()) {
    return raw.trim().replace(/\/$/, '');
  }
  // Production builds without an explicit env still need a real host — not localhost.
  if (import.meta.env?.PROD) {
    return PRODUCTION_MP_HTTP;
  }
  return DEFAULT_MP_HTTP;
}

/** WebSocket URL carries only a short-lived, single-use connection ticket. */
export function getPlayPoolMpWsUrl(ticket) {
  const http = getPlayPoolMpHttpUrl();
  if (!http) return null;
  const wsBase = http.replace(/^http/i, 'ws');
  const q = encodeURIComponent(ticket || '');
  return `${wsBase}/ws?ticket=${q}`;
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

/** A host that answered recently is still awake — skip the round trip. */
const AWAKE_TTL_MS = 5 * 60 * 1000;
let wakeInFlight = null;
let lastAwakeAt = 0;

async function pingPlayPoolMpHealth(http, timeoutMs) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl
    ? setTimeout(() => ctrl.abort(), timeoutMs)
    : null;
  try {
    const res = await fetch(`${http}/health`, {
      method: 'GET',
      signal: ctrl?.signal,
      cache: 'no-store'
    });
    if (res.ok) lastAwakeAt = Date.now();
    return { ok: res.ok, status: res.status };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Wake a sleeping free-tier host before opening the WebSocket.
 * Concurrent callers share one request. Safe no-op on localhost / network errors.
 */
export function wakePlayPoolMpServer({ timeoutMs = 55000 } = {}) {
  const http = getPlayPoolMpHttpUrl();
  if (!http || isPlayPoolMpLocalhostUrl(http)) return Promise.resolve({ ok: true, skipped: true });
  if (Date.now() - lastAwakeAt < AWAKE_TTL_MS) return Promise.resolve({ ok: true, cached: true });
  if (!wakeInFlight) {
    wakeInFlight = pingPlayPoolMpHealth(http, timeoutMs).finally(() => {
      wakeInFlight = null;
    });
  }
  return wakeInFlight;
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
    return 'Could not reach the match server. If this is the first visit in a while, wait ~30s for the server to wake, then try again. Locally: cd services/play-pool-mp && npm run dev.';
  }
  if (raw.includes('watch-not-found')) {
    return 'That game has ended or is no longer open to watchers.';
  }
  return CHALLENGE_MESSAGES[raw] || raw;
}

const CHALLENGE_MESSAGES = {
  'sign-in-required': 'Sign in to host or join the line at a public table.',
  'public-table-use-line': 'That code belongs to a public table — find it under “Challenge table” on the launcher and join the line.',
  'line-full': 'The line is full right now. Try again in a bit.',
  'rejoin-expired': 'Too late to get back in line automatically — tap Join the line.',
  'not-called': 'It’s not your turn yet.',
  'already-seated': 'You’re already at the table.',
  'auth-verify-unavailable': 'Could not confirm your sign-in with the server. Try again in a moment.',
  'invalid-session': 'Your sign-in expired. Sign in again to play public tables.',
  'public-table-rotates': 'Public tables rotate — the next challenger is up.',
  'room-not-joinable': 'That match has already started — only its two players can rejoin.',
  'match-ended': 'That match has ended.',
  'not-a-seat': 'You are no longer seated at that table.',
  'room-not-found': 'No open table with that code — check the code and try again.'
};

/** Always true for now — lobby is on the Play Pool launcher. */
export function isPlayPoolOnlineEnabled() {
  return true;
}
