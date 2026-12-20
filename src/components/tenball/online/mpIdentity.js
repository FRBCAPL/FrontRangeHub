/**
 * Play Pool MP identity. Guests authenticate with a credential issued and signed
 * by the match server. The public guest id identifies the player; it cannot be
 * used to authenticate.
 *
 * A stored credential is reused until it is close to expiration. Signed-in
 * players send their Supabase JWT without waiting for guest issuance.
 */
import { supabase } from '@shared/config/supabase.js';
import { getPlayPoolMpHttpUrl } from './mpConfig.js';
import { clearActiveOnlineRoom } from './onlineActiveRoom.js';

const CREDENTIAL_KEY = 'frph-play-pool-mp-guest-credential';
const PUBLIC_ID_KEY = 'frph-play-pool-mp-guest-public-id';
const EXPIRY_KEY = 'frph-play-pool-mp-guest-expires-at';
const IDENTITY_CHANGE_KEY = 'frph-play-pool-mp-guest-identity-changed';
const RENEW_EARLY_MS = 24 * 60 * 60 * 1000;

let memoryCredential = null;
let memoryPublicId = null;
let memoryExpiresAt = null;
let issueInFlight = null;

function readStored(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}

function storedCredential() {
  return memoryCredential || readStored(CREDENTIAL_KEY);
}

function storedPublicId() {
  return memoryPublicId || readStored(PUBLIC_ID_KEY);
}

function credentialExpiry(credential) {
  if (memoryCredential === credential && Number.isFinite(memoryExpiresAt)) return memoryExpiresAt;
  const stored = Number(readStored(EXPIRY_KEY));
  if (Number.isFinite(stored) && stored > 0 && readStored(CREDENTIAL_KEY) === credential) return stored;
  const match = /^guest:v1\.[^.]+\.(\d{10,16})\./.exec(String(credential || ''));
  return match ? Number(match[1]) : null;
}

function credentialUsable(credential, now = Date.now()) {
  if (!credential || !String(credential).startsWith('guest:v1.')) return false;
  const expiresAt = credentialExpiry(credential);
  return Number.isFinite(expiresAt) && expiresAt - now > RENEW_EARLY_MS;
}

function remember(issued) {
  const previousId = storedPublicId();
  memoryCredential = issued.credential;
  memoryPublicId = issued.userId;
  memoryExpiresAt = Number(issued.expiresAt) || credentialExpiry(issued.credential);
  writeStored(CREDENTIAL_KEY, issued.credential);
  writeStored(PUBLIC_ID_KEY, issued.userId);
  writeStored(EXPIRY_KEY, memoryExpiresAt ? String(memoryExpiresAt) : null);
  if (previousId && previousId !== issued.userId) {
    clearActiveOnlineRoom();
    writeStored(IDENTITY_CHANGE_KEY, '1');
    try {
      window.dispatchEvent(new CustomEvent('play-pool-guest-identity-changed', {
        detail: { previousUserId: previousId, userId: issued.userId }
      }));
    } catch {
      /* non-browser */
    }
  }
}

export function consumeGuestIdentityChangeNotice() {
  if (readStored(IDENTITY_CHANGE_KEY) !== '1') return null;
  writeStored(IDENTITY_CHANGE_KEY, null);
  return 'Your previous guest session expired, so a new guest identity was created. Earlier tables cannot be rejoined with the new identity.';
}

async function requestGuestCredential() {
  const current = storedCredential();
  const headers = { 'content-type': 'application/json' };
  if (current) headers.authorization = `Bearer ${current}`;
  const res = await fetch(`${getPlayPoolMpHttpUrl()}/auth/guest`, {
    method: 'POST',
    headers,
    cache: 'no-store'
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.ok || typeof body.credential !== 'string' || typeof body.userId !== 'string') {
    throw new Error(body?.reason || 'guest-credential-unavailable');
  }
  remember(body);
  return body.credential;
}

/** Credential from the match server. Valid stored credentials are reused. */
export function getPlayPoolMpGuestCredential() {
  const current = storedCredential();
  if (credentialUsable(current)) return Promise.resolve(current);
  if (!issueInFlight) {
    issueInFlight = requestGuestCredential()
      .catch((err) => {
        const stored = storedCredential();
        const expiresAt = credentialExpiry(stored);
        if (stored && Number.isFinite(expiresAt) && expiresAt > Date.now()) return stored;
        throw err;
      })
      .finally(() => {
        issueInFlight = null;
      });
  }
  return issueInFlight;
}

/** Public guest identity for display. The credential is obtained separately. */
export function getPlayPoolMpDevIdentity() {
  const userId = storedPublicId();
  const displayName = userId ? `Player ${userId.slice(-4)}` : 'Guest';
  return {
    userId,
    displayName,
    token: storedCredential() || '',
    mode: 'dev'
  };
}

async function signedInJwt() {
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || null;
  } catch {
    return null;
  }
}

/**
 * Token for HTTP authorization headers.
 * Signed-in accounts use `sb:<jwt>` and do not depend on guest issuance.
 * Guests use the server-issued guest credential.
 */
export async function getPlayPoolMpToken() {
  const jwt = await signedInJwt();
  if (jwt) return `sb:${jwt}`;
  return getPlayPoolMpGuestCredential();
}

/** Exchange a credential for a short-lived, single-use WebSocket ticket. */
export async function requestPlayPoolMpWsTicket(credential) {
  const res = await fetch(`${getPlayPoolMpHttpUrl()}/auth/ws-ticket`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${credential}`
    },
    cache: 'no-store'
  });
  const body = await res.json().catch(() => null);
  if (res.status === 404) {
    const err = new Error('match-server-update-required');
    err.reason = 'match-server-update-required';
    throw err;
  }
  if (!res.ok || !body?.ok || typeof body.ticket !== 'string') {
    throw new Error(body?.reason || 'connection-ticket-unavailable');
  }
  return body.ticket;
}
