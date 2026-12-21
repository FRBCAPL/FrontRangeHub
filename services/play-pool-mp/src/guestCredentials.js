/**
 * Server-issued guest credentials.
 *
 * The public player id (`guest_...`) identifies a seat and may be visible to the
 * opponent. It is not a credential. Authentication requires a token signed by
 * this server:
 *
 *   guest:v1.<userId>.<expiresAtMs>.<hmac>
 *
 * Production requires PLAY_POOL_MP_GUEST_SECRET (at least 32 characters) and
 * rejects unsigned legacy `dev:<id>` tokens. Outside production, an ephemeral
 * process secret is used when no secret is configured, and legacy dev tokens
 * remain available for local smoke scripts.
 */
import crypto from 'node:crypto';

export const GUEST_CREDENTIAL_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MIN_SECRET_LENGTH = 32;
const GUEST_ID = /^guest_[a-f0-9]{24}$/;

let ephemeralSecret = null;

export function isProduction(env = process.env) {
  return env.NODE_ENV === 'production';
}

function guestSecret(env = process.env) {
  const configured = String(env.PLAY_POOL_MP_GUEST_SECRET || '').trim();
  if (configured) {
    if (configured.length < MIN_SECRET_LENGTH) return null;
    return configured;
  }
  if (isProduction(env)) return null;
  if (!ephemeralSecret) ephemeralSecret = crypto.randomBytes(32).toString('hex');
  return ephemeralSecret;
}

/**
 * Key for signing saved private-match copies. Production uses the stable guest
 * secret. Development without a configured secret uses a fixed key so saved
 * copies remain readable after a local server restart.
 */
export function savedMatchSigningSecret(env = process.env) {
  const configured = String(env.PLAY_POOL_MP_GUEST_SECRET || '').trim();
  if (configured && configured.length >= MIN_SECRET_LENGTH) return configured;
  if (isProduction(env)) return null;
  return 'play-pool-development-saved-match-signing-key';
}

export function guestCredentialsAvailable(env = process.env) {
  return Boolean(guestSecret(env));
}

export function legacyDevAuthAllowed(env = process.env) {
  if (isProduction(env)) return false;
  return env.PLAY_POOL_MP_ALLOW_DEV_AUTH !== '0';
}

function sign(secret, userId, expiresAt) {
  return crypto.createHmac('sha256', secret).update(`v1.${userId}.${expiresAt}`).digest('base64url');
}

function newGuestId() {
  return `guest_${crypto.randomBytes(12).toString('hex')}`;
}

export function issueGuestCredential({ userId = null, now = Date.now(), env = process.env } = {}) {
  const secret = guestSecret(env);
  if (!secret) return { ok: false, reason: 'guest-auth-not-configured' };
  const id = userId && GUEST_ID.test(userId) ? userId : newGuestId();
  const expiresAt = now + GUEST_CREDENTIAL_TTL_MS;
  const credential = `guest:v1.${id}.${expiresAt}.${sign(secret, id, expiresAt)}`;
  return {
    ok: true,
    userId: id,
    credential,
    expiresAt,
    displayName: `Player ${id.slice(-4)}`
  };
}

export function verifyGuestCredential(token, { now = Date.now(), env = process.env } = {}) {
  const secret = guestSecret(env);
  if (!secret) return { ok: false, reason: 'guest-auth-not-configured' };
  const body = String(token || '').slice('guest:'.length);
  const parts = body.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return { ok: false, reason: 'invalid-guest-credential' };
  const [, userId, expiresRaw, signature] = parts;
  if (!GUEST_ID.test(userId) || !/^\d{10,16}$/.test(expiresRaw)) {
    return { ok: false, reason: 'invalid-guest-credential' };
  }
  const expected = Buffer.from(sign(secret, userId, expiresRaw));
  const actual = Buffer.from(String(signature));
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return { ok: false, reason: 'invalid-guest-credential' };
  }
  if (Number(expiresRaw) <= now) return { ok: false, reason: 'guest-credential-expired' };
  return {
    ok: true,
    userId,
    displayName: `Player ${userId.slice(-4)}`,
    mode: 'dev',
    guestCredential: true,
    expiresAt: Number(expiresRaw)
  };
}

/** Renew only when the caller presents a credential this server issued. */
export function issueOrRenewGuestCredential(presented, options = {}) {
  const raw = String(presented || '').trim();
  if (raw.startsWith('guest:')) {
    const verified = verifyGuestCredential(raw, options);
    if (verified.ok) return issueGuestCredential({ ...options, userId: verified.userId });
  }
  return issueGuestCredential(options);
}
