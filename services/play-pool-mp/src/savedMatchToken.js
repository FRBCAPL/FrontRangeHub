/**
 * Signed copies of saved private matches.
 *
 * The match server on Render has no persistent disk, and its rooms live in
 * memory. Each player therefore keeps a copy signed by the server. A resume
 * uploads that copy, and the server accepts it only when the signature matches
 * and the caller is one of the two players named in it.
 *
 * Token format: base64url(JSON payload) + "." + HMAC-SHA256 signature
 */
import crypto from 'node:crypto';
import { savedMatchSigningSecret } from './guestCredentials.js';

const PREFIX = 'saved-private:v1.';
export const MAX_SAVED_TOKEN_CHARS = 4 * 1024 * 1024;

function signature(secret, body) {
  return crypto.createHmac('sha256', secret).update(PREFIX + body).digest('base64url');
}

export function signSavedMatch(payload, { env = process.env } = {}) {
  const secret = savedMatchSigningSecret(env);
  if (!secret) return { ok: false, reason: 'saved-match-signing-unavailable' };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return { ok: true, token: `${body}.${signature(secret, body)}` };
}

export function verifySavedMatch(token, { env = process.env } = {}) {
  const secret = savedMatchSigningSecret(env);
  if (!secret) return { ok: false, reason: 'saved-match-signing-unavailable' };
  const raw = String(token || '');
  if (!raw || raw.length > MAX_SAVED_TOKEN_CHARS) return { ok: false, reason: 'invalid-saved-match' };
  const dot = raw.lastIndexOf('.');
  if (dot <= 0) return { ok: false, reason: 'invalid-saved-match' };
  const body = raw.slice(0, dot);
  const expected = Buffer.from(signature(secret, body));
  const actual = Buffer.from(raw.slice(dot + 1));
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return { ok: false, reason: 'invalid-saved-match' };
  }
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload || payload.kind !== 'private-match-save' || payload.version !== 1) {
      return { ok: false, reason: 'invalid-saved-match' };
    }
    if (!payload.roomId || !Array.isArray(payload.seats) || !payload.checkpoint) {
      return { ok: false, reason: 'invalid-saved-match' };
    }
    return { ok: true, payload };
  } catch {
    return { ok: false, reason: 'invalid-saved-match' };
  }
}

export function savedMatchIncludesUser(payload, userId) {
  return Boolean(userId) && (payload?.seats || []).some((s) => s?.userId === String(userId));
}
