/**
 * Phase 4A — shot execution policy boundary (contract only).
 *
 * Player intent ≠ resolved physical strike.
 * Authority-owned policy (difficulty, timing, assistance, RNG) lands in Phase 5;
 * this module defines the seam so commands do not accept client-resolved strikes.
 */

/**
 * @typedef {import('./contracts.js').ShotIntent} ShotIntent
 * @typedef {import('./contracts.js').ResolvedPhysicalStrike} ResolvedPhysicalStrike
 */

export const SHOT_POLICY_BOUNDARY_VERSION = '4a.1';

/**
 * Validate player-submitted shot intent (not physics velocities).
 * @param {unknown} intent
 * @returns {{ ok: true, intent: ShotIntent } | { ok: false, errors: string[] }}
 */
export function validateShotIntent(intent) {
  const errors = [];
  if (!intent || typeof intent !== 'object') {
    return { ok: false, errors: ['intent-not-object'] };
  }
  if (typeof intent.angle !== 'number' || !Number.isFinite(intent.angle)) {
    errors.push('invalid-angle');
  }
  if (typeof intent.power !== 'number' || !Number.isFinite(intent.power)) {
    errors.push('invalid-power');
  } else if (intent.power < 0 || intent.power > 1) {
    errors.push('power-out-of-range');
  }
  // Reject payloads that look like client-resolved strikes.
  if (intent.vx != null || intent.vy != null || intent.resolvedStrike != null) {
    errors.push('resolved-strike-not-allowed-in-intent');
  }
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    intent: {
      angle: intent.angle,
      power: intent.power,
      spin: intent.spin && typeof intent.spin === 'object'
        ? { x: Number(intent.spin.x) || 0, y: Number(intent.spin.y) || 0 }
        : { x: 0, y: 0 },
      timingOffset: intent.timingOffset ?? null,
      call: intent.call && typeof intent.call === 'object'
        ? { ballId: intent.call.ballId ?? null, pocketId: intent.call.pocketId ?? null }
        : { ballId: null, pocketId: null }
    }
  };
}

/**
 * Future: authority applies difficulty / timing / assistance / seed → ResolvedPhysicalStrike.
 * Phase 4A does not implement policy; stub documents the API.
 * @param {ShotIntent} _intent
 * @param {object} _policyContext
 * @returns {never}
 */
export function resolveStrikeFromIntent(_intent, _policyContext) {
  throw new Error(
    'resolveStrikeFromIntent is not implemented in Phase 4A (deferred to 4B/5 policy)'
  );
}

/**
 * Boundary note for docs/tests.
 */
export function describeShotPolicyBoundary() {
  return {
    version: SHOT_POLICY_BOUNDARY_VERSION,
    playerSubmits: 'ShotIntent (angle, power, spin, timing input, call)',
    sessionOwns: 'validation → (future) policy → ResolvedPhysicalStrike → physics',
    clientsMustNot: 'supply authoritative vx/vy or bypass difficulty/timing',
    presentationExcluded: [
      'aim drag frames',
      'meter animation',
      'camera',
      'cue preview'
    ]
  };
}
