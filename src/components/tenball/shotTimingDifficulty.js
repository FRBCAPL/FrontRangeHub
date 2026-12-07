/**
 * Aim-accuracy meter difficulty from shot setup (and later player XP).
 * Oscillation speed prefers locked table geometry (shotDifficulty) when provided.
 */

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/**
 * @param {object} opts
 * @param {number} [opts.power] 0…1 cue power
 * @param {number} [opts.english] spin magnitude 0…1 (or signed; abs used)
 * @param {number} [opts.shotDifficulty] 0…1 geometry difficulty from Lock Aim
 * @param {number} [opts.skillLevel] future XP/level — higher eases the meter (default 1)
 * @param {number} [opts.skillEasePerLevel] how much each level above 1 softens difficulty
 */
export function timingMeterParams({
  power = 0.5,
  english = 0,
  shotDifficulty = null,
  skillLevel = 1,
  skillEasePerLevel = 0.04
} = {}) {
  const p = clamp(Number(power) || 0, 0, 1);
  const spin = clamp(Math.abs(Number(english) || 0), 0, 1);
  const geo = shotDifficulty == null ? null : clamp(Number(shotDifficulty) || 0, 0, 1);
  // Soft/slow cue + no spin → easy; max power + max tip english → hard.
  const shotDemand = clamp(p * 0.55 + spin * 0.75, 0, 1);
  // Hook for a later level/experience system (higher skill → easier meter).
  const skillEase = clamp((Math.max(1, Number(skillLevel) || 1) - 1) * skillEasePerLevel, 0, 0.4);
  const controlDemand = clamp(shotDemand - skillEase, 0, 1);
  // Let tip english move Easy → Medium/Hard even on a soft geometric line.
  const difficulty = geo == null
    ? controlDemand
    : clamp(geo * 0.58 + controlDemand * 0.42, 0, 1);

  // Speed: locked geometry first; power + spin nudge.
  // Easy ~0.16 Hz; hard ~0.42 Hz.
  const hz = geo == null
    ? 0.18 + difficulty * 0.2
    : 0.16 + geo * 0.2 + spin * 0.1 + p * 0.05;
  // Large green zone when soft; tight when blasting with english / hard geometry.
  const sweetHalf = 0.28 - difficulty * 0.2;

  return {
    hz,
    sweetHalf: clamp(sweetHalf, 0.07, 0.3),
    difficulty,
    shotDemand,
    skillEase,
    shotDifficulty: geo
  };
}

/**
 * Map raw meter offset (−1…1) through the sweet zone into an aim miss (−1…1).
 * - Dead center → 0 (exact locked line)
 * - In green → very small left/right pull
 * - Outside green → rising aim error toward the rails
 */
export function timingErrorFromOffset(offset, sweetHalf = 0.14) {
  const t = clamp(Number(offset) || 0, -1, 1);
  const half = clamp(Number(sweetHalf) || 0.14, 0.04, 0.4);
  const abs = Math.abs(t);
  const side = t === 0 ? 1 : Math.sign(t);

  // Perfect: true center of the green zone.
  const perfectSlop = Math.min(0.012, half * 0.1);
  if (abs <= perfectSlop) return 0;

  if (abs <= half) {
    // Soft residual in green — still nearly on the locked line.
    // half 0.07 → max residual ~0.02; half 0.28 → ~0.07
    const maxInSweet = clamp(0.015 + (half - 0.07) * 0.26, 0.015, 0.07);
    return side * (abs / half) * maxInSweet;
  }

  // Missed the green — aim error ramps clearly toward the rails.
  const outer = (abs - half) / Math.max(1 - half, 0.001);
  return side * (0.18 + outer * 0.82);
}

/** True when the effective miss is a dead-center strike. */
export function isPerfectTiming(miss) {
  return Math.abs(Number(miss) || 0) < 1e-6;
}

/** True when the effective miss is still inside the "very good" sweet band. */
export function isSweetTiming(miss) {
  return Math.abs(Number(miss) || 0) <= 0.1;
}
