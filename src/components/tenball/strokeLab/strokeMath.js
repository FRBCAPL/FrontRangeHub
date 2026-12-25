/**
 * Lab-only gesture → ShotIntent mapping.
 * Production shipping policy is untouched; stroke modes use deterministic
 * directional errors (no random jitter) so feel is learnable.
 */
import { MAX_SHOT_SPEED, SHOT_ANGLE_JITTER, englishFromControl } from '../constants.js';
import { applyPowerAccuracy, scaleEnglishAmountForSpeed } from '../shotPowerDifficulty.js';
import { clamp, clamp01 } from './labConfig.js';

/**
 * Forward tip speed (px/ms) → power 0…1 with soft-end curve.
 */
export function powerFromStrokeSpeed(speedPxPerMs, config) {
  const full = Math.max(0.2, Number(config.speedFullPower) || 3.2);
  const curve = Math.max(0.35, Math.min(1.6, Number(config.softCurve) || 0.5));
  const n = clamp01((Number(speedPxPerMs) || 0) / full);
  const scale = clamp(Number(config.powerScale) || 0.48, 0.2, 1);
  return clamp01(Math.pow(n, curve) * scale);
}

/**
 * Pull distance (0…maxPull) → power for pull-and-release mode.
 */
export function powerFromPull(pullPx, config) {
  const maxPull = Math.max(20, Number(config.maxPullPx) || 120);
  const curve = Math.max(0.35, Math.min(1.6, Number(config.softCurve) || 0.5));
  const n = clamp01((Number(pullPx) || 0) / maxPull);
  const scale = clamp(Number(config.powerScale) || 0.48, 0.2, 1);
  return clamp01(Math.pow(n, curve) * scale);
}

/**
 * Natural stroke: speed sets the hit, but you must draw back for real power.
 * Short flicks stay soft even if the mouse is fast.
 */
export function powerFromNaturalStroke(speedPxPerMs, peakPullPx, config) {
  const speedP = powerFromStrokeSpeed(speedPxPerMs, config);
  const maxPull = Math.max(20, Number(config.maxPullPx) || 120);
  const pullNorm = clamp01((Number(peakPullPx) || 0) / maxPull);
  // Need a real draw for anything above a nudge.
  const pullGate = 0.22 + 0.78 * pullNorm;
  return clamp01(speedP * pullGate);
}

/**
 * How fast this draw must be returned to deliver the whole Loaded amount.
 * Measured against the backswing that was actually taken, so a short pull
 * does not need the same mouse speed as a full-rail blast.
 * About a 200ms stroke back through the ball.
 */
export const SIDE_CUE_FULL_STROKE_SPEED = 0.005;

/** Once the return stroke is this firm, Hit matches Loaded. */
const SIDE_CUE_FIRM_STROKE = 0.72;

/** How much power the current draw has loaded, before the forward stroke. */
export function sideCueLoadedPower(peakPullNorm, config) {
  const scale = clamp(Number(config.powerScale) || 0.48, 0.2, 1);
  return clamp01(peakPullNorm) * scale;
}

/**
 * Side cue: draw depth is the ceiling, forward-stroke speed decides how much of it you hit.
 * A slow push stays soft. A firm stroke through the ball delivers the Loaded number,
 * including the short pulls used for "Try __% to pocket".
 * A short pull still cannot reach full-table power, even if the mouse is fast.
 */
export function powerFromSideCueStroke(normSpeedPerMs, peakPullNorm, config) {
  const pull = clamp01(peakPullNorm);
  const loaded = sideCueLoadedPower(pull, config);
  const full = Math.max(0.002, Number(config.sideCueFullSpeed) || SIDE_CUE_FULL_STROKE_SPEED);
  const returnSpeed = (Number(normSpeedPerMs) || 0) / Math.max(pull, 0.12);
  const speed = clamp01(returnSpeed / full);
  if (speed <= 0) return 0;
  const curve = Math.max(0.55, Math.min(1.15, Number(config.sideCueSpeedCurve) || 0.85));
  const pace = speed >= SIDE_CUE_FIRM_STROKE ? 1 : speed / SIDE_CUE_FIRM_STROKE;
  return clamp01(loaded * Math.pow(pace, curve));
}

/** Ignore this much rail drift (−1…1) before a side-cue stroke counts as crooked. */
export const SIDE_CUE_STRAIGHT_DEAD = 0.16;

/** Leftover drift past the dead zone that becomes a full miss. Larger is more forgiving. */
export const SIDE_CUE_STRAIGHT_SPAN = 1.15;

/**
 * How far the forward stroke has left the backswing line, −1…1.
 * 0 means the cue is still on the line it was drawn back along.
 */
export function sideCueStraightness(align, backAlign) {
  const delta = clamp(Number(align) || 0, -1, 1) - clamp(Number(backAlign) || 0, -1, 1);
  const abs = Math.abs(delta);
  if (abs <= SIDE_CUE_STRAIGHT_DEAD) return 0;
  const signed = Math.sign(delta) * (abs - SIDE_CUE_STRAIGHT_DEAD);
  return clamp(signed / SIDE_CUE_STRAIGHT_SPAN, -1, 1);
}

/** Turn that straightness into the lateral px the aim and english bleed already use. */
export function lateralPxFromStraight(straight, config = {}) {
  const s = clamp(Number(straight) || 0, -1, 1);
  if (Math.abs(s) < 1e-4) return 0;
  const tol = Math.max(12, Number(config.accuracyTolerancePx) || 90);
  const dead = Math.max(0, Number(config.lateralDeadZonePx) || 14);
  return Math.sign(s) * (dead + Math.abs(s) * Math.max(8, tol - dead));
}

/**
 * Lateral tip deviation (px, signed left/right of aim line) → timingOffset −1…1.
 * Dead-zone ignores small mouse wobble; only the excess counts.
 */
export function timingFromLateral(lateralPx, config) {
  const tol = Math.max(12, Number(config.accuracyTolerancePx) || 90);
  const dead = Math.max(0, Number(config.lateralDeadZonePx) || 14);
  const raw = Number(lateralPx) || 0;
  const abs = Math.abs(raw);
  if (abs <= dead) return 0;
  const signed = Math.sign(raw) * (abs - dead);
  return clamp(signed / Math.max(8, tol - dead), -1, 1);
}

/**
 * Lab stroke policy: directional aim miss from timingOffset, power from intent×powerOffset.
 * No RNG — prototype fairness/feel, not shipping competitive policy.
 */
export function resolveLabStrokeStrike(intent, config = {}) {
  const angle = Number(intent.angle);
  const power = clamp01(intent.power);
  if (!Number.isFinite(angle)) {
    return { ok: false, errors: ['invalid-angle'] };
  }

  const t = clamp(intent.timingOffset ?? 0, -1, 1);
  const pMiss = clamp(intent.powerOffset ?? 0, -1, 1);
  const strikePower = applyPowerAccuracy(power, pMiss);

  const err = Math.abs(t);
  const side = t === 0 ? 1 : Math.sign(t);
  let strikeAngle = angle;
  if (err > 1e-6) {
    // Stronger directional miss than shipping green band so lateral feel is obvious.
    const aimScale = err <= 0.1
      ? err * 0.55
      : 0.55 + (err - 0.1) * 2.8;
    const jitterScale = Number(config.aimJitterScale);
    const scale = Number.isFinite(jitterScale) ? jitterScale : 0.75;
    strikeAngle = angle + side * SHOT_ANGLE_JITTER * aimScale * scale;
  }

  const speed = Math.max(0.05, strikePower) * MAX_SHOT_SPEED;
  const vx = Math.cos(strikeAngle) * speed;
  const vy = Math.sin(strikeAngle) * speed;

  const english = clamp01(intent.english ?? 0);
  const englishDirection = Number(intent.englishDirection ?? 90);
  const speedScaled = scaleEnglishAmountForSpeed(english, strikePower);
  const shotEnglish = englishFromControl(speedScaled, englishDirection);

  return {
    ok: true,
    strike: {
      vx,
      vy,
      spinX: 0,
      spinY: 0,
      spinFollow: shotEnglish.follow,
      spinSide: shotEnglish.side,
      resolvedAngle: strikeAngle,
      resolvedPower: strikePower,
      policyProfile: 'stroke-lab-local',
      notForCompetitiveAuthority: true
    },
    intent: {
      angle,
      power,
      timingOffset: t,
      powerOffset: pMiss,
      english,
      englishDirection
    }
  };
}

/**
 * Project a table-space point onto cue pull / lateral axes.
 * pull > 0 = tip behind the resting contact point (drawn back).
 * lateral: + = right of aim direction.
 */
export function projectCueGesture({ pointerX, pointerY, cueX, cueY, aimAngle, ballRadius }) {
  const ux = Math.cos(aimAngle);
  const uy = Math.sin(aimAngle);
  // Tip rest sits on the cue-ball surface opposite the shot direction.
  const restX = cueX - ux * ballRadius;
  const restY = cueY - uy * ballRadius;
  const dx = pointerX - restX;
  const dy = pointerY - restY;
  // Along aim: negative = behind ball (pull), positive = through/past contact.
  const along = dx * ux + dy * uy;
  const pull = Math.max(0, -along);
  const pastContact = Math.max(0, along);
  const lx = -uy;
  const ly = ux;
  const lateral = dx * lx + dy * ly;
  return { pull, pastContact, lateral, restX, restY, tipX: pointerX, tipY: pointerY };
}

export function tipPositionFromPull({ cueX, cueY, aimAngle, ballRadius, pull, lateral }) {
  const ux = Math.cos(aimAngle);
  const uy = Math.sin(aimAngle);
  const lx = -uy;
  const ly = ux;
  const restX = cueX - ux * ballRadius;
  const restY = cueY - uy * ballRadius;
  return {
    tipX: restX - ux * pull + lx * lateral,
    tipY: restY - uy * pull + ly * lateral,
    restX,
    restY
  };
}
