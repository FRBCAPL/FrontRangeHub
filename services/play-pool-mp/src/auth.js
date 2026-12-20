/**
 * Auth for Play Pool MP.
 *
 * Token forms (WS `?token=` or HTTP `Authorization: Bearer`):
 * - `guest:v1.<id>.<exp>.<sig>` server-issued guest credential
 * - `dev:<guestId>`            legacy guest identity; accepted only outside production
 * - `sb:<supabaseJwt>`         signed-in Play Pool account, verified with Supabase
 * - `sb:<jwt>;<guest token>`   signed-in, with guest fallback when Supabase
 *                              verification is not configured on this server
 *
 * Guest credentials are signed with PLAY_POOL_MP_GUEST_SECRET. Production fails
 * closed when that secret is missing.
 *
 * Supabase verification needs SUPABASE_URL + SUPABASE_ANON_KEY (public values).
 * Creating a public challenge table requires mode 'supabase' in production.
 * Authenticated guests with signed credentials may join the line and play at
 * existing public challenge tables.
 */

import {
  legacyDevAuthAllowed,
  verifyGuestCredential
} from './guestCredentials.js';

const VERIFY_CACHE_MS = 5 * 60 * 1000;
const VERIFY_TIMEOUT_MS = 6000;
/** @type {Map<string, { at: number, result: object }>} */
const verifyCache = new Map();

function supabaseConfig() {
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
  const anonKey = String(process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  return url && anonKey ? { url, anonKey } : null;
}

export function isSupabaseAuthConfigured() {
  return Boolean(supabaseConfig());
}

/** Public-table creation accepts unverified development identities only outside production. */
export function publicTablesAllowDev() {
  if (process.env.NODE_ENV === 'production') return false;
  if (process.env.PLAY_POOL_MP_PUBLIC_ALLOW_DEV === '1') return true;
  if (process.env.PLAY_POOL_MP_PUBLIC_ALLOW_DEV === '0') return false;
  return process.env.NODE_ENV !== 'production';
}

export function isVerifiedAuth(auth) {
  return auth?.mode === 'supabase' || (auth?.mode === 'dev' && publicTablesAllowDev());
}

function parseDevToken(token) {
  if (!legacyDevAuthAllowed()) {
    return { ok: false, reason: 'dev-auth-disabled' };
  }
  const userId = token.slice(4).trim();
  if (!userId) return { ok: false, reason: 'invalid-dev-token' };
  // Verified account ids are namespaced; a guest token must never claim one.
  if (userId.startsWith('sb_')) return { ok: false, reason: 'invalid-dev-token' };
  return { ok: true, userId, displayName: userId.slice(0, 40), mode: 'dev' };
}

async function verifySupabaseJwt(jwt) {
  const cfg = supabaseConfig();
  if (!cfg) return { ok: false, reason: 'supabase-auth-not-configured' };
  const now = Date.now();
  const cached = verifyCache.get(jwt);
  if (cached && now - cached.at < VERIFY_CACHE_MS) return cached.result;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), VERIFY_TIMEOUT_MS);
  let result;
  try {
    const res = await fetch(`${cfg.url}/auth/v1/user`, {
      headers: { apikey: cfg.anonKey, authorization: `Bearer ${jwt}` },
      signal: ctrl.signal
    });
    if (!res.ok) {
      result = { ok: false, reason: 'invalid-session' };
    } else {
      const user = await res.json();
      const meta = user?.user_metadata || {};
      const name = String(
        meta.display_name || meta.full_name || meta.name
        || [meta.first_name, meta.last_name].filter(Boolean).join(' ')
        || String(user?.email || '').split('@')[0]
        || 'Player'
      ).slice(0, 40);
      result = user?.id
        ? { ok: true, userId: `sb_${user.id}`, displayName: name, mode: 'supabase' }
        : { ok: false, reason: 'invalid-session' };
    }
  } catch {
    // Network trouble is not the caller's fault — do not cache.
    return { ok: false, reason: 'auth-verify-unavailable' };
  } finally {
    clearTimeout(timer);
  }
  verifyCache.set(jwt, { at: now, result });
  if (verifyCache.size > 2000) {
    for (const [k, v] of verifyCache) {
      if (now - v.at > VERIFY_CACHE_MS) verifyCache.delete(k);
    }
  }
  return result;
}

/** Sync parse for dev tokens only (tests / legacy callers). */
export function parseAuthToken(raw) {
  if (!raw || typeof raw !== 'string') return { ok: false, reason: 'missing-token' };
  const token = raw.trim();
  if (token.startsWith('guest:')) return verifyGuestCredential(token);
  if (token.startsWith('dev:')) return parseDevToken(token);
  return { ok: false, reason: 'unsupported-token' };
}

function parseGuestPart(part) {
  if (part.startsWith('guest:')) return verifyGuestCredential(part);
  return parseDevToken(part);
}

export async function resolveAuthToken(raw) {
  if (!raw || typeof raw !== 'string') return { ok: false, reason: 'missing-token' };
  const parts = raw.trim().split(';').map((p) => p.trim()).filter(Boolean);
  const sbPart = parts.find((p) => p.startsWith('sb:'));
  const devPart = parts.find((p) => p.startsWith('guest:') || p.startsWith('dev:'));
  if (sbPart) {
    const verified = await verifySupabaseJwt(sbPart.slice(3).trim());
    if (verified.ok) return verified;
    // Fallback keeps private matches working when this server cannot verify.
    if (devPart) {
      const dev = parseGuestPart(devPart);
      // Lets a local server (no Supabase config) still label signed-in accounts in chat.
      return dev.ok && verified.reason === 'supabase-auth-not-configured' ? { ...dev, claimsAccount: true } : dev;
    }
    return verified;
  }
  if (devPart) return parseGuestPart(devPart);
  return { ok: false, reason: 'unsupported-token' };
}

function rawTokenFromRequest(req) {
  const header = req.headers.authorization || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : '';
  return bearer;
}

export function authFromHttpRequest(req) {
  return resolveAuthToken(rawTokenFromRequest(req));
}
