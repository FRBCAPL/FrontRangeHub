/**
 * Stroke Lab tunables — edited in-lab, not in shipping policy.
 */

export const SHOOT_MODES = Object.freeze({
  METERS: 'meters',
  PULL_RELEASE: 'pull-release',
  STROKE_LADDER: 'stroke-ladder',
  NATURAL: 'natural',
  SIDE_CUE: 'side-cue'
});

export const SHOOT_MODE_OPTIONS = [
  { id: SHOOT_MODES.SIDE_CUE, label: 'Side Cue' },
  { id: SHOOT_MODES.NATURAL, label: 'Natural Stroke (on table)' },
  { id: SHOOT_MODES.STROKE_LADDER, label: 'Stroke + Ladder' },
  { id: SHOOT_MODES.PULL_RELEASE, label: 'Pull & Release' },
  { id: SHOOT_MODES.METERS, label: 'Meters (baseline)' }
];

/** Side Cue is the experiment to try first. */
export const DEFAULT_SHOOT_MODE = SHOOT_MODES.SIDE_CUE;

/** Default lab feel knobs (all editable in UI). Tuned for easier mouse control. */
export function createDefaultLabConfig() {
  return {
    /** px/ms at full power (higher = much softer typical mouse strokes). */
    speedFullPower: 3.2,
    /** Soft-end curve: lower expands delicate control. */
    softCurve: 0.5,
    /** Final multiplier on natural/stroke power (keeps shots from blasting). */
    powerScale: 0.48,
    /** Lateral px → full miss. Higher = more forgiving offline. */
    accuracyTolerancePx: 110,
    /** Dead-zone px — small wobble does not count as a miss. */
    lateralDeadZonePx: 18,
    /** Scales directional aim miss. Lower = less punishment. */
    aimJitterScale: 0.28,
    /** Min forward tip speed (px/ms) to fire on contact cross. */
    fireSpeedMin: 0.04,
    /** Max cue pull-back in table pixels. */
    maxPullPx: 120,
    /** Power ladder steps for meters / stroke-ladder modes. */
    ladderPower: 0.28
  };
}

export function clamp01(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  return Math.max(0, Math.min(1, x));
}

export function clamp(n, lo, hi) {
  const x = Number(n);
  if (!Number.isFinite(x)) return lo;
  return Math.max(lo, Math.min(hi, x));
}
