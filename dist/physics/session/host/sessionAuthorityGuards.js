/**
 * Phase 4F.3 — prove legacy authoritative paths are unreachable in session mode.
 */
export const SESSION_AUTHORITY_GUARDS_VERSION = '4f.3';

const hits = [];

export function resetLegacyAuthorityHits() {
  hits.length = 0;
}

export function readLegacyAuthorityHits() {
  return hits.slice();
}

/**
 * @param {string} label  e.g. 'animateBalls', 'commitRotationPlan', 'handleShoot-legacy'
 * @param {{ strict?: boolean }} [opts]
 * @returns {true} always — caller should return immediately when session mode
 */
export function blockLegacyAuthority(label, opts = {}) {
  hits.push({ label, at: Date.now() });
  const msg = `[play-pool][session-engine] blocked legacy authority: ${label}`;
  // eslint-disable-next-line no-console
  console.error(msg);
  const strict = opts.strict
    ?? (typeof window !== 'undefined' && window.__PLAY_POOL_SESSION_STRICT__ === true);
  if (strict) {
    throw new Error(`session-engine-forbids-legacy:${label}`);
  }
  return true;
}

export function assertSessionMode(sessionMode, label) {
  if (!sessionMode) return false;
  return blockLegacyAuthority(label);
}
