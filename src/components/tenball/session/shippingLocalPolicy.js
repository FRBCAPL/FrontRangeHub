/**
 * Phase 4F.1 — authority-owned `shipping-local` shot-execution policy.
 *
 * Mirrors SimplePoolGame.handleShoot strike math (human timing bands + random
 * jitter outside sweet spot).
 * Computer: no extra strike jitter — planner withAimMiss is already in plan.aimAngle
 * and is what the host telegraphs on the aim line (WYSIWYG vs computer).
 * Does NOT re-apply presentation aim-assist or timing-meter mapping.
 *
 * RNG is session-construction owned — never from player commands.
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

export const SHIPPING_LOCAL_POLICY_VERSION = '4f.1-aim-tip';
export const SHIPPING_LOCAL_PROFILE = 'shipping-local';

/** Human / computer strike paths in shipping handleShoot. */
export const STRIKE_KIND = Object.freeze({
  HUMAN: 'human',
  COMPUTER: 'computer'
});

/**
 * @param {object} [opts]
 * @param {() => number} [opts.random]  injectable RNG in [0,1); default Math.random
 * @param {string|null} [opts.seedRef]  match/stream seed ref for reproducibility metadata
 */
export function createShippingLocalPolicy({ random = Math.random, seedRef = null } = {}) {
  if (typeof random !== 'function') {
    throw new Error('createShippingLocalPolicy requires random()');
  }

  /**
   * Resolve angle/power from intent (post-meter timingOffset + powerOffset).
   * Hit meter → aim; power meter → delivered speed. Computer keeps telegraphed plan.
   * @param {object} intent  validated ShotIntent + strikeKind
   * @returns {{ ok: true, strikeAngle: number, strikePower: number, samplesUsed: number, strikeKind: string }
   *   | { ok: false, errors: string[] }}
   */
  function resolveAnglePower(intent) {
    const angle = Number(intent.angle);
    const power = Number(intent.power);
    if (!Number.isFinite(angle) || !Number.isFinite(power)) {
      return { ok: false, errors: ['invalid-angle-or-power'] };
    }
    if (power < 0 || power > 1) {
      return { ok: false, errors: ['power-out-of-range'] };
    }

    const strikeKind = intent.strikeKind === STRIKE_KIND.COMPUTER
      ? STRIKE_KIND.COMPUTER
      : STRIKE_KIND.HUMAN;

    let strikeAngle;
    let strikePower;
    let samplesUsed = 0;

    if (strikeKind === STRIKE_KIND.COMPUTER) {
      // Telegraph shows plan.aimAngle/power; keep the stroke identical so aim lines match.
      strikeAngle = angle;
      strikePower = power;
      samplesUsed = 0;
    } else {
      const t = typeof intent.timingOffset === 'number'
        ? Math.max(-1, Math.min(1, intent.timingOffset))
        : 0;
      const pMiss = typeof intent.powerOffset === 'number'
        ? Math.max(-1, Math.min(1, intent.powerOffset))
        : 0;
      const err = Math.abs(t);
      const side = t === 0 ? 1 : Math.sign(t);
      // Power meter owns delivered speed (selected power × accuracy).
      strikePower = applyPowerAccuracy(power, pMiss);
      if (err < 1e-6) {
        strikeAngle = angle;
      } else if (err <= 0.1) {
        // In / near green: soft pull off the locked line.
        const aimScale = err * 0.45;
        strikeAngle = angle + side * SHOT_ANGLE_JITTER * aimScale;
      } else {
        // Outside green: clearer left/right miss + a touch of noise.
        const aimScale = 0.5 + (err - 0.1) * 2.6;
        const r0 = random();
        samplesUsed = 1;
        strikeAngle = angle
          + side * SHOT_ANGLE_JITTER * aimScale
          + (r0 - 0.5) * SHOT_ANGLE_JITTER * 0.4;
      }
    }

    if (!Number.isFinite(strikeAngle) || !Number.isFinite(strikePower)) {
      return { ok: false, errors: ['resolved-strike-not-finite'] };
    }

    return { ok: true, strikeAngle, strikePower, samplesUsed, strikeKind };
  }

  /**
   * Full physical strike (velocities + english) — authority-owned.
   */
  function resolveStrike(intent) {
    const ap = resolveAnglePower(intent);
    if (!ap.ok) return ap;

    const speed = Math.max(0.05, ap.strikePower) * MAX_SHOT_SPEED;
    const vx = Math.cos(ap.strikeAngle) * speed;
    const vy = Math.sin(ap.strikeAngle) * speed;
    if (!Number.isFinite(vx) || !Number.isFinite(vy)) {
      return { ok: false, errors: ['resolved-velocity-not-finite'] };
    }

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

    // Aim miss (outside green) soft-scrubs tip english; green keeps the dial.
    const timingOffset = typeof intent.timingOffset === 'number' ? intent.timingOffset : 0;
    const tipped = ap.strikeKind === STRIKE_KIND.HUMAN
      ? applyAimMissToEnglish(english, englishDirection, timingOffset)
      : { english, englishDirection };
    // Faster stroke keeps less english; softer stroke keeps more.
    const speedScaledEnglish = scaleEnglishAmountForSpeed(tipped.english, ap.strikePower);
    const shotEnglish = englishFromControl(speedScaledEnglish, tipped.englishDirection);

    return {
      ok: true,
      strike: {
        vx,
        vy,
        // spinX/Y stay 0: no mid-path swerve from the dial (rail/object contact only).
        spinX: 0,
        spinY: 0,
        spinFollow: shotEnglish.follow,
        spinSide: shotEnglish.side,
        policyVersion: SHIPPING_LOCAL_POLICY_VERSION,
        policyProfile: SHIPPING_LOCAL_PROFILE,
        temporary: false,
        notForCompetitiveAuthority: false,
        resolvedAngle: ap.strikeAngle,
        resolvedPower: ap.strikePower,
        strikeKind: ap.strikeKind,
        randomSamplesUsed: ap.samplesUsed,
        seedRef: seedRef == null ? null : String(seedRef)
      }
    };
  }

  return {
    version: SHIPPING_LOCAL_POLICY_VERSION,
    profile: SHIPPING_LOCAL_PROFILE,
    resolveAnglePower,
    resolveStrike,
    /** Expose for tests — same function reference session uses */
    random
  };
}

/**
 * Independent legacy-reference of shipping handleShoot strike math.
 * Grounded in SimplePoolGame.jsx handleShoot (~1860–1888) — not imported by production host.
 * Used only for parity tests against createShippingLocalPolicy.
 */
export function legacyHandleShootStrikeReference(input, random = Math.random) {
  const {
    aimAngle,
    power,
    timingOffset = null,
    powerOffset = null,
    computerShooting = false,
    english = 0,
    englishDirection = 90
  } = input;

  let strikeAngle;
  let strikePower;
  let samplesUsed = 0;

  if (computerShooting) {
    // Match createShippingLocalPolicy computer path (telegraph === stroke).
    strikeAngle = aimAngle;
    strikePower = power;
    samplesUsed = 0;
  } else {
    const t = typeof timingOffset === 'number' ? Math.max(-1, Math.min(1, timingOffset)) : 0;
    const pMiss = typeof powerOffset === 'number' ? Math.max(-1, Math.min(1, powerOffset)) : 0;
    const err = Math.abs(t);
    const side = t === 0 ? 1 : Math.sign(t);
    strikePower = applyPowerAccuracy(power, pMiss);
    if (err < 1e-6) {
      strikeAngle = aimAngle;
    } else if (err <= 0.1) {
      const aimScale = err * 0.45;
      strikeAngle = aimAngle + side * SHOT_ANGLE_JITTER * aimScale;
    } else {
      const aimScale = 0.5 + (err - 0.1) * 2.6;
      const r0 = random();
      samplesUsed = 1;
      strikeAngle = aimAngle
        + side * SHOT_ANGLE_JITTER * aimScale
        + (r0 - 0.5) * SHOT_ANGLE_JITTER * 0.4;
    }
  }

  const speed = Math.max(0.05, strikePower) * MAX_SHOT_SPEED;
  const tipped = computerShooting
    ? { english, englishDirection }
    : applyAimMissToEnglish(english, englishDirection, timingOffset);
  const speedScaledEnglish = scaleEnglishAmountForSpeed(tipped.english, strikePower);
  const shotEnglish = englishFromControl(speedScaledEnglish, tipped.englishDirection);
  return {
    strikeAngle,
    strikePower,
    vx: Math.cos(strikeAngle) * speed,
    vy: Math.sin(strikeAngle) * speed,
    spinFollow: shotEnglish.follow,
    spinSide: shotEnglish.side,
    samplesUsed
  };
}
