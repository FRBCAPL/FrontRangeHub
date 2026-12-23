/**
 * Phase 4A/4B/4F.1 — shot execution policy boundary.
 *
 * Player intent ≠ resolved physical strike.
 * Authority owns difficulty / timing / assistance / randomness (Phase 5 for competitive RNG).
 *
 * Profiles:
 * - `local-deterministic` (temporary harness): shipping timing bands WITHOUT Math.random
 * - `shipping-local` (4F.1): mirrors handleShoot including random jitter; injectable RNG
 */
import {
  MAX_SHOT_SPEED,
  SHOT_ANGLE_JITTER,
  englishFromControl
} from '../constants.js';
import {
  applyAimMissToEnglish,
  applyPowerAccuracy,
  scaleEnglishAmountForSpeed
} from '../shotPowerDifficulty.js';
import { validateCall } from './calledShot.js';
import {
  createShippingLocalPolicy,
  SHIPPING_LOCAL_PROFILE,
  STRIKE_KIND
} from './shippingLocalPolicy.js';

export const SHOT_POLICY_BOUNDARY_VERSION = '4f.1';

/** Explicit temporary profile — retain for harnesses / regression. */
export const TEMPORARY_POLICY_PROFILE = 'local-deterministic';

export { SHIPPING_LOCAL_PROFILE, STRIKE_KIND };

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
  if (intent.powerOffset != null && !Number.isFinite(Number(intent.powerOffset))) {
    errors.push('invalid-powerOffset');
  }
  const callCheck = validateCall(intent.call, {
    present: Object.prototype.hasOwnProperty.call(intent, 'call')
  });
  if (!callCheck.ok) errors.push(...callCheck.errors);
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
      powerOffset: intent.powerOffset == null ? 0 : Number(intent.powerOffset),
      // Absent when the submission omitted call information, so the committed call stays.
      ...(callCheck.present ? { call: callCheck.call, callProvided: true } : { callProvided: false }),
      /** Optional push-out stroke flag (rotation); authority still validates eligibility via rules */
      isPushOut: Boolean(intent.isPushOut),
      /** Straight Pool CSI 6-11 — preserved into settle eval context */
      safetyCalled: Boolean(intent.safetyCalled)
    }
  };
}

/**
 * Authority-owned resolution: intent → physical strike parameters.
 * @param {object} intent validated ShotIntent
 * @param {object} [policyContext]
 * @param {string} [policyContext.profile]
 * @param {ReturnType<typeof createShippingLocalPolicy>} [policyContext.shippingPolicy]
 * @param {() => number} [policyContext.random]
 * @returns {{ ok: true, strike: ResolvedPhysicalStrike } | { ok: false, errors: string[] }}
 */
export function resolveStrikeFromIntent(intent, policyContext = {}) {
  const profile = policyContext.profile || TEMPORARY_POLICY_PROFILE;

  const checked = intent.angle != null && intent.power != null
    ? { ok: true, intent: { ...intent } }
    : validateShotIntent(intent);
  if (!checked.ok) return checked;

  // Authority / caller must supply strikeKind; default human for harness-only calls.
  const strikeKind = checked.intent.strikeKind === STRIKE_KIND.COMPUTER
    ? STRIKE_KIND.COMPUTER
    : STRIKE_KIND.HUMAN;
  checked.intent.strikeKind = strikeKind;

  if (profile === SHIPPING_LOCAL_PROFILE || profile === 'shipping-local') {
    const policy = policyContext.shippingPolicy
      || createShippingLocalPolicy({ random: policyContext.random || Math.random });
    return policy.resolveStrike(checked.intent);
  }

  if (profile !== TEMPORARY_POLICY_PROFILE && profile !== 'local-deterministic') {
    return {
      ok: false,
      errors: [`unsupported-policy-profile-${profile}`]
    };
  }

  const i = checked.intent;
  // Computer path under deterministic harness: no random (tests stay stable).
  // Production cutover uses shipping-local for both human and computer.
  if (i.strikeKind === STRIKE_KIND.COMPUTER) {
    const speed = Math.max(0.05, i.power) * MAX_SHOT_SPEED;
    const vx = Math.cos(i.angle) * speed;
    const vy = Math.sin(i.angle) * speed;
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
        resolvedAngle: i.angle,
        resolvedPower: i.power,
        strikeKind: STRIKE_KIND.COMPUTER,
        randomSamplesUsed: 0,
        seedRef: null
      }
    };
  }

  const t = Math.max(-1, Math.min(1, Number(i.timingOffset) || 0));
  const pMiss = Math.max(-1, Math.min(1, Number(i.powerOffset) || 0));
  const err = Math.abs(t);
  const side = t === 0 ? 1 : Math.sign(t);

  // Deterministic harness: aim meter → line; power meter → speed.
  let strikeAngle = i.angle;
  const strikePower = applyPowerAccuracy(i.power, pMiss);
  if (err < 1e-6) {
    strikeAngle = i.angle;
  } else if (err <= 0.1) {
    const aimScale = err * 0.45;
    strikeAngle = i.angle + side * SHOT_ANGLE_JITTER * aimScale;
  } else {
    const aimScale = 0.5 + (err - 0.1) * 2.6;
    strikeAngle = i.angle + side * SHOT_ANGLE_JITTER * aimScale;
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

  const tipped = applyAimMissToEnglish(i.english || 0, i.englishDirection ?? 90, t);
  const speedScaledEnglish = scaleEnglishAmountForSpeed(tipped.english, strikePower);
  const shotEnglish = englishFromControl(speedScaledEnglish, tipped.englishDirection);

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
      strikeKind: STRIKE_KIND.HUMAN,
      randomSamplesUsed: 0,
      seedRef: null
    }
  };
}

export function describeShotPolicyBoundary() {
  return {
    version: SHOT_POLICY_BOUNDARY_VERSION,
    temporaryProfile: TEMPORARY_POLICY_PROFILE,
    shippingProfile: SHIPPING_LOCAL_PROFILE,
    playerSubmits: 'ShotIntent (angle, power, english, timingOffset, powerOffset, call) — strikeKind ignored',
    sessionOwns: 'strikeKind from players[].controller; validation → policy → strike → physics',
    clientsMustNot: [
      'supply authoritative vx/vy or bypass difficulty/timing',
      'supply authoritative strikeKind (use players[].controller)'
    ],
    presentationExcluded: [
      'aim drag frames',
      'meter animation',
      'aim assistance (applied before intent.angle)',
      'timingErrorFromOffset / sweet-zone mapping (applied before timingOffset)',
      'powerErrorFromOffset / sweet-zone mapping (applied before powerOffset)',
      'camera',
      'cue preview'
    ],
    competitiveNote:
      'shipping-local uses injectable Math.random for local parity; Phase 5 adds seedRef / reproducibility'
  };
}

export { createShippingLocalPolicy };
