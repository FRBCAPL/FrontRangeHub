/**
 * Phase 4A/4B — shot execution policy boundary.
 *
 * Player intent ≠ resolved physical strike.
 * Authority owns difficulty / timing / assistance / randomness (Phase 5 for competitive RNG).
 *
 * TEMPORARY (4B): `local-deterministic` mirrors shipping timing→aim math WITHOUT Math.random
 * terms. NOT suitable for competitive multiplayer authorization.
 */
import {
  MAX_SHOT_SPEED,
  SHOT_ANGLE_JITTER,
  SHOT_POWER_JITTER,
  englishFromControl
} from '../constants.js';

export const SHOT_POLICY_BOUNDARY_VERSION = '4b.1';

/** Explicit temporary profile — replace for competitive play (Phase 5). */
export const TEMPORARY_POLICY_PROFILE = 'local-deterministic';

/**
 * @typedef {import('./contracts.js').ShotIntent} ShotIntent
 * @typedef {import('./contracts.js').ResolvedPhysicalStrike} ResolvedPhysicalStrike
 */

/**
 * Validate player-submitted shot intent (not physics velocities).
 * @param {unknown} intent
 * @returns {{ ok: true, intent: object } | { ok: false, errors: string[] }}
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
  if (intent.vx != null || intent.vy != null || intent.resolvedStrike != null) {
    errors.push('resolved-strike-not-allowed-in-intent');
  }
  if (intent.timingOffset != null && !Number.isFinite(Number(intent.timingOffset))) {
    errors.push('invalid-timingOffset');
  }
  if (errors.length) return { ok: false, errors };

  const english = intent.english != null ? Number(intent.english) : 0;
  const englishDirection = intent.englishDirection != null
    ? Number(intent.englishDirection)
    : 90;
  if (!Number.isFinite(english) || english < 0 || english > 1) {
    return { ok: false, errors: ['invalid-english'] };
  }
  if (!Number.isFinite(englishDirection)) {
    return { ok: false, errors: ['invalid-englishDirection'] };
  }

  return {
    ok: true,
    intent: {
      angle: intent.angle,
      power: intent.power,
      english,
      englishDirection,
      spin: intent.spin && typeof intent.spin === 'object'
        ? { x: Number(intent.spin.x) || 0, y: Number(intent.spin.y) || 0 }
        : { x: 0, y: 0 },
      timingOffset: intent.timingOffset == null ? 0 : Number(intent.timingOffset),
      call: intent.call && typeof intent.call === 'object'
        ? { ballId: intent.call.ballId ?? null, pocketId: intent.call.pocketId ?? null }
        : { ballId: null, pocketId: null },
      /** Optional push-out stroke flag (rotation); authority still validates eligibility via rules */
      isPushOut: Boolean(intent.isPushOut)
    }
  };
}

/**
 * Authority-owned resolution: intent → physical strike parameters.
 * @param {object} intent validated ShotIntent
 * @param {object} [policyContext]
 * @returns {{ ok: true, strike: ResolvedPhysicalStrike } | { ok: false, errors: string[] }}
 */
export function resolveStrikeFromIntent(intent, policyContext = {}) {
  const profile = policyContext.profile || TEMPORARY_POLICY_PROFILE;
  if (profile !== TEMPORARY_POLICY_PROFILE && profile !== 'local-deterministic') {
    return {
      ok: false,
      errors: [`unsupported-policy-profile-${profile}`]
    };
  }

  const checked = intent.angle != null && intent.power != null
    ? { ok: true, intent }
    : validateShotIntent(intent);
  if (!checked.ok) return checked;

  const i = checked.intent;
  const t = Math.max(-1, Math.min(1, Number(i.timingOffset) || 0));
  const err = Math.abs(t);
  const side = t === 0 ? 1 : Math.sign(t);

  // Shipping human path without Math.random noise (temporary deterministic).
  let strikeAngle = i.angle;
  let strikePower = i.power;
  if (err < 1e-6) {
    strikeAngle = i.angle;
    strikePower = i.power;
  } else if (err <= 0.1) {
    const aimScale = err * 0.55;
    strikeAngle = i.angle + side * SHOT_ANGLE_JITTER * aimScale;
    strikePower = i.power * (1 + t * SHOT_POWER_JITTER * 0.2);
  } else {
    const aimScale = 0.55 + (err - 0.1) * 2.4;
    strikeAngle = i.angle + side * SHOT_ANGLE_JITTER * aimScale;
    strikePower = i.power * (1 + t * SHOT_POWER_JITTER * 1.5);
  }

  if (!Number.isFinite(strikeAngle) || !Number.isFinite(strikePower)) {
    return { ok: false, errors: ['resolved-strike-not-finite'] };
  }

  const speed = Math.max(0.05, strikePower) * MAX_SHOT_SPEED;
  const vx = Math.cos(strikeAngle) * speed;
  const vy = Math.sin(strikeAngle) * speed;
  if (!Number.isFinite(vx) || !Number.isFinite(vy)) {
    return { ok: false, errors: ['resolved-velocity-not-finite'] };
  }

  const shotEnglish = englishFromControl(i.english || 0, i.englishDirection ?? 90);

  return {
    ok: true,
    strike: {
      vx,
      vy,
      spinX: 0,
      spinY: 0,
      spinFollow: shotEnglish.follow,
      spinSide: shotEnglish.side,
      policyVersion: SHOT_POLICY_BOUNDARY_VERSION,
      policyProfile: TEMPORARY_POLICY_PROFILE,
      temporary: true,
      notForCompetitiveAuthority: true,
      resolvedAngle: strikeAngle,
      resolvedPower: strikePower,
      seedRef: null
    }
  };
}

export function describeShotPolicyBoundary() {
  return {
    version: SHOT_POLICY_BOUNDARY_VERSION,
    temporaryProfile: TEMPORARY_POLICY_PROFILE,
    playerSubmits: 'ShotIntent (angle, power, english, timingOffset, call)',
    sessionOwns: 'validation → policy → ResolvedPhysicalStrike → physics',
    clientsMustNot: 'supply authoritative vx/vy or bypass difficulty/timing',
    presentationExcluded: [
      'aim drag frames',
      'meter animation',
      'camera',
      'cue preview'
    ],
    competitiveNote:
      'local-deterministic omits Math.random jitter; unsuitable for multiplayer authority until Phase 5'
  };
}
