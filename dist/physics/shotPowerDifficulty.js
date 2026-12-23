/**
 * Power-accuracy meter difficulty from shot setup.
 * Selected power stays the intent; the meter decides how close the delivered speed is.
 * Oscillation speed prefers locked table geometry (shotDifficulty) when provided.
 */

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Max ± fraction of selected power at a full miss (−1…1). */
export const POWER_ACCURACY_SCALE = 0.32;

/**
 * @param {object} opts
 * @param {number} [opts.power] 0…1 cue power intent
 * @param {number} [opts.english] spin magnitude 0…1 (abs used)
 * @param {number} [opts.railsBeforeObject] cue cushions before first object ball (kicks)
 * @param {number} [opts.shotDifficulty] 0…1 geometry difficulty from Lock Aim
 * @param {number} [opts.skillLevel] future XP — higher eases the meter
 * @param {number} [opts.skillEasePerLevel]
 */
export function powerMeterParams({
  power = 0.5,
  english = 0,
  railsBeforeObject = 0,
  shotDifficulty = null,
  skillLevel = 1,
  skillEasePerLevel = 0.04
} = {}) {
  const p = clamp(Number(power) || 0, 0, 1);
  const spin = clamp(Math.abs(Number(english) || 0), 0, 1);
  const rails = clamp(Math.floor(Number(railsBeforeObject) || 0), 0, 4);
  const geo = shotDifficulty == null ? null : clamp(Number(shotDifficulty) || 0, 0, 1);
  // Soft + no spin + no kick → easy; blast + english + multi-rail kick → hard.
  // Spin weighs heavily — max tip english alone should push demand well into "hard".
  const shotDemand = clamp(p * 0.55 + spin * 0.72 + rails * 0.14, 0, 1);
  const skillEase = clamp((Math.max(1, Number(skillLevel) || 1) - 1) * skillEasePerLevel, 0, 0.4);
  const controlDemand = clamp(shotDemand - skillEase, 0, 1);
  // Geometry still leads, but power/spin must move the label (was 82/18 — spin barely showed).
  const difficulty = geo == null
    ? controlDemand
    : clamp(geo * 0.58 + controlDemand * 0.42, 0, 1);

  // Speed: locked geometry first; power + spin + rails nudge.
  // Easy ~0.14 Hz; hard ~0.42 Hz.
  const hz = geo == null
    ? 0.14 + p * 0.22 + spin * 0.1 + rails * 0.022
    : 0.14 + geo * 0.2 + spin * 0.1 + p * 0.05 + rails * 0.015;
  const sweetHalf = 0.3 - difficulty * 0.22;

  return {
    hz,
    sweetHalf: clamp(sweetHalf, 0.07, 0.32),
    difficulty,
    shotDemand,
    skillEase,
    rails,
    shotDifficulty: geo
  };
}

/**
 * Map raw meter offset (−1 left … 0 … +1 right) → power adjustment (−1…1).
 * Convention (applyPowerAccuracy): positive = more power, negative = less power.
 * - Green zone → near exact selected power (tiny residual toward the edge)
 * - Outside green → error grows in proportion to distance past the green
 * - Left of green → more power; right of green → less power
 */
export function powerErrorFromOffset(offset, sweetHalf = 0.14) {
  const t = clamp(Number(offset) || 0, -1, 1);
  const half = clamp(Number(sweetHalf) || 0.14, 0.04, 0.4);
  const abs = Math.abs(t);
  // Invert meter side: left (t<0) → +power, right (t>0) → −power
  const powerSide = t === 0 ? 0 : -Math.sign(t);

  const perfectSlop = Math.min(0.012, half * 0.1);
  if (abs <= perfectSlop) return 0;

  if (abs <= half) {
    // Still in green — stay close to the selector (max ~2–8% of full scale).
    const maxInSweet = clamp(0.02 + (half - 0.07) * 0.28, 0.02, 0.08);
    return powerSide * (abs / half) * maxInSweet;
  }

  // Past the green: 0 at the edge → 1 at the rail, linear with miss distance.
  const outer = (abs - half) / Math.max(1 - half, 0.001);
  return powerSide * clamp(outer, 0, 1);
}

/** Apply meter miss to selected power → delivered strike power in 0…1. */
export function applyPowerAccuracy(selectedPower, powerOffset, scale = POWER_ACCURACY_SCALE) {
  const power = clamp(Number(selectedPower) || 0, 0, 1);
  const miss = clamp(Number(powerOffset) || 0, -1, 1);
  const s = clamp(Number(scale) || POWER_ACCURACY_SCALE, 0, 0.6);
  // miss > 0 → firmer than set; miss < 0 → softer than set.
  return clamp(power * (1 + miss * s), 0.05, 1);
}

/**
 * Delivered speed scales tip english: more speed → less spin, less speed → more spin.
 * Returns a multiplier for follow/side from englishFromControl.
 */
export function spinScaleFromDeliveredPower(strikePower) {
  const p = clamp(Number(strikePower) || 0, 0.05, 1);
  // Soft (~0.2) ≈ 1.2× spin; medium (~0.5) ≈ 1.0×; full ≈ 0.72×
  return clamp(1.28 - p * 0.56, 0.65, 1.35);
}

/** Scale tip english amount by delivered strike power. */
export function scaleEnglishAmountForSpeed(englishAmount, strikePower) {
  const amount = clamp(Number(englishAmount) || 0, 0, 1);
  if (!(amount > 0)) return 0;
  return clamp(amount * spinScaleFromDeliveredPower(strikePower), 0, 1);
}

/** Aim-meter green half-width (matches soft aim band in shipping policy). */
export const AIM_SWEET_HALF = 0.1;

/**
 * Soft tip error from Aim meter miss.
 * Inside green: keep dialed english.
 * Outside green: slight tip-amount loss + small direction drift with miss side.
 * Zero dial english stays zero (no invented spin).
 *
 * @param {number} englishAmount 0…1
 * @param {number} englishDirectionDegrees tip compass
 * @param {number} timingOffset Aim meter −1…1
 * @returns {{ english: number, englishDirection: number }}
 */
export function applyAimMissToEnglish(englishAmount, englishDirectionDegrees, timingOffset) {
  const amount = clamp(Number(englishAmount) || 0, 0, 1);
  let degrees = Number(englishDirectionDegrees);
  if (!Number.isFinite(degrees)) degrees = 90;
  const t = clamp(Number(timingOffset) || 0, -1, 1);
  const err = Math.abs(t);
  if (!(amount > 0) || err <= AIM_SWEET_HALF) {
    return { english: amount, englishDirection: degrees };
  }
  const outside = clamp(
    (err - AIM_SWEET_HALF) / Math.max(1 - AIM_SWEET_HALF, 0.001),
    0,
    1
  );
  // Cap: ~15% tip loss and ~10° tip compass drift at a full miss.
  const nextAmount = amount * (1 - 0.15 * outside);
  const side = t === 0 ? 0 : Math.sign(t);
  const nextDegrees = degrees + side * (10 * outside);
  return {
    english: clamp(nextAmount, 0, 1),
    englishDirection: ((nextDegrees % 360) + 360) % 360
  };
}

export function isPerfectPower(miss) {
  return Math.abs(Number(miss) || 0) < 1e-6;
}

export function isSweetPower(miss) {
  return Math.abs(Number(miss) || 0) <= 0.1;
}
