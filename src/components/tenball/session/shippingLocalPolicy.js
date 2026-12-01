/**
 * Phase 4F.1 — authority-owned `shipping-local` shot-execution policy.
 *
 * Mirrors SimplePoolGame.handleShoot strike math (human timing bands + random
 * jitter outside sweet spot; computer fixed 0.15 jitter × random).
 * Does NOT re-apply computerOpponent planner aim error (that lives in plan.aimAngle).
 * Does NOT re-apply presentation aim-assist or timing-meter mapping.
 *
 * RNG is session-construction owned — never from player commands.
 */
import {
  MAX_SHOT_SPEED,
  SHOT_ANGLE_JITTER,
  SHOT_POWER_JITTER,
  englishFromControl
} from '../constants.js';

export const SHIPPING_LOCAL_POLICY_VERSION = '4f.1';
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
   * Resolve angle/power from intent fields (post-meter effective timingOffset).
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
      // Shipping: jitter = 0.15; two Math.random() samples (angle then power).
      const jitter = 0.15;
      const r0 = random();
      const r1 = random();
      samplesUsed = 2;
      strikeAngle = angle + (r0 - 0.5) * SHOT_ANGLE_JITTER * jitter;
      strikePower = power * (1 + (r1 - 0.5) * SHOT_POWER_JITTER * jitter);
    } else {
      const t = typeof intent.timingOffset === 'number'
        ? Math.max(-1, Math.min(1, intent.timingOffset))
        : 0;
      const err = Math.abs(t);
      const side = t === 0 ? 1 : Math.sign(t);
      if (err < 1e-6) {
        strikeAngle = angle;
        strikePower = power;
      } else if (err <= 0.1) {
        const aimScale = err * 0.55;
        strikeAngle = angle + side * SHOT_ANGLE_JITTER * aimScale;
        strikePower = power * (1 + t * SHOT_POWER_JITTER * 0.2);
      } else {
        // Outside green: two additional Math.random() samples (angle then power).
        const aimScale = 0.55 + (err - 0.1) * 2.4;
        const r0 = random();
        const r1 = random();
        samplesUsed = 2;
        strikeAngle = angle
          + side * SHOT_ANGLE_JITTER * aimScale
          + (r0 - 0.5) * SHOT_ANGLE_JITTER * 0.35;
        strikePower = power * (
          1
          + t * SHOT_POWER_JITTER * 1.5
          + (r1 - 0.5) * SHOT_POWER_JITTER * 0.45
        );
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

    const shotEnglish = englishFromControl(english, englishDirection);

    return {
      ok: true,
      strike: {
        vx,
        vy,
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
    computerShooting = false,
    english = 0,
    englishDirection = 90
  } = input;

  let strikeAngle;
  let strikePower;
  let samplesUsed = 0;

  if (computerShooting) {
    const jitter = 0.15;
    const r0 = random();
    const r1 = random();
    samplesUsed = 2;
    strikeAngle = aimAngle + (r0 - 0.5) * SHOT_ANGLE_JITTER * jitter;
    strikePower = power * (1 + (r1 - 0.5) * SHOT_POWER_JITTER * jitter);
  } else {
    const t = typeof timingOffset === 'number' ? Math.max(-1, Math.min(1, timingOffset)) : 0;
    const err = Math.abs(t);
    const side = t === 0 ? 1 : Math.sign(t);
    if (err < 1e-6) {
      strikeAngle = aimAngle;
      strikePower = power;
    } else if (err <= 0.1) {
      const aimScale = err * 0.55;
      strikeAngle = aimAngle + side * SHOT_ANGLE_JITTER * aimScale;
      strikePower = power * (1 + t * SHOT_POWER_JITTER * 0.2);
    } else {
      const aimScale = 0.55 + (err - 0.1) * 2.4;
      const r0 = random();
      const r1 = random();
      samplesUsed = 2;
      strikeAngle = aimAngle
        + side * SHOT_ANGLE_JITTER * aimScale
        + (r0 - 0.5) * SHOT_ANGLE_JITTER * 0.35;
      strikePower = power * (
        1
        + t * SHOT_POWER_JITTER * 1.5
        + (r1 - 0.5) * SHOT_POWER_JITTER * 0.45
      );
    }
  }

  const speed = Math.max(0.05, strikePower) * MAX_SHOT_SPEED;
  const shotEnglish = englishFromControl(english, englishDirection);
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
