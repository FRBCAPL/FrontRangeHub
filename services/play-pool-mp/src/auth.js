/**
 * Auth for Play Pool MP.
 * Dev: accept `dev:<userId>` tokens (local smoke only).
 * Prod: set PLAY_POOL_MP_REQUIRE_JWT=1 and wire Supabase JWT verification later.
 */
export function parseAuthToken(raw) {
  if (!raw || typeof raw !== 'string') {
    return { ok: false, reason: 'missing-token' };
  }
  const token = raw.trim();
  if (token.startsWith('dev:')) {
    const allowDev = process.env.PLAY_POOL_MP_ALLOW_DEV_AUTH !== '0';
    if (!allowDev && process.env.NODE_ENV === 'production') {
      return { ok: false, reason: 'dev-auth-disabled' };
    }
    const userId = token.slice(4).trim();
    if (!userId) return { ok: false, reason: 'invalid-dev-token' };
    return {
      ok: true,
      userId,
      displayName: userId.slice(0, 40),
      mode: 'dev'
    };
  }
  // Placeholder until Stage B JWT verification is wired.
  if (process.env.PLAY_POOL_MP_REQUIRE_JWT === '1') {
    return { ok: false, reason: 'jwt-not-configured' };
  }
  return { ok: false, reason: 'unsupported-token' };
}

export function authFromHttpRequest(req) {
  const header = req.headers.authorization || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : '';
  const queryToken = typeof req.query?.token === 'string' ? req.query.token : '';
  return parseAuthToken(bearer || queryToken);
}
