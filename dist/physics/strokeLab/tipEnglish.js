/**
 * Tip position on the cue-ball face → english intent.
 * Face coords: x = right, y = up (follow). Center = 0 english.
 */
import { clamp, clamp01 } from './labConfig.js';

/** Max tip radius as fraction of ball (near rim = extreme english; past = miscue feel). */
export const TIP_MAX_RADIUS = 0.92;

/**
 * @param {number} tipX -1…1 (right positive)
 * @param {number} tipY -1…1 (up = follow)
 */
export function tipToEnglish(tipX, tipY) {
  const x = Number(tipX) || 0;
  const y = Number(tipY) || 0;
  const raw = Math.hypot(x, y);
  if (raw < 1e-4) {
    return { english: 0, englishDirection: 90, tipX: 0, tipY: 0, radius: 0 };
  }
  const radius = Math.min(TIP_MAX_RADIUS, raw);
  const scale = radius / raw;
  const nx = x * scale;
  const ny = y * scale;
  // Match englishFromControl: 0° right, 90° draw, 180° left, 270° follow.
  let deg = (Math.atan2(-ny, nx) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return {
    english: clamp01(radius),
    englishDirection: deg,
    tipX: nx,
    tipY: ny,
    radius
  };
}

export function clampTipToBall(tipX, tipY, maxR = TIP_MAX_RADIUS) {
  const x = Number(tipX) || 0;
  const y = Number(tipY) || 0;
  const r = Math.hypot(x, y);
  const lim = Math.max(0.05, Math.min(1, maxR));
  if (r <= lim || r < 1e-6) return { tipX: clamp(x, -1, 1), tipY: clamp(y, -1, 1) };
  return { tipX: (x / r) * lim, tipY: (y / r) * lim };
}

/**
 * Offline stroke bleeds tip contact sideways from intended english.
 * +lateral (stick right of center) → tip hits further right on the face.
 */
export function bleedTipFromStroke(tipX, tipY, lateralPx, config = {}) {
  const tol = Math.max(12, Number(config.accuracyTolerancePx) || 90);
  const dead = Math.max(0, Number(config.lateralDeadZonePx) || 14);
  const raw = Number(lateralPx) || 0;
  const abs = Math.abs(raw);
  if (abs <= dead) {
    return clampTipToBall(tipX, tipY);
  }
  const signed = Math.sign(raw) * (abs - dead);
  // A crooked side-cue stroke adds a little side. It should not rewrite the tip.
  const shift = clamp(signed / Math.max(8, tol - dead), -1, 1) * 0.22;
  return clampTipToBall((Number(tipX) || 0) + shift, Number(tipY) || 0);
}

/** Short coach label for tip face, e.g. "Center", "Draw 40%", "L+Follow". */
export function formatTipCoachLabel(tipX, tipY) {
  const resolved = tipToEnglish(tipX, tipY);
  if (resolved.english < 0.06) return 'Center';
  const parts = [];
  const ax = Math.abs(resolved.tipX);
  const ay = Math.abs(resolved.tipY);
  if (ax >= 0.08) parts.push(resolved.tipX > 0 ? 'R' : 'L');
  if (ay >= 0.08) parts.push(resolved.tipY > 0 ? 'Follow' : 'Draw');
  const pct = Math.round(resolved.english * 100);
  return `${parts.join('+') || 'Tip'} ${pct}%`;
}

/** Offline severity 0…1 from lateral (after dead zone). */
export function offlineAmount(lateralPx, config = {}) {
  const tol = Math.max(12, Number(config.accuracyTolerancePx) || 90);
  const dead = Math.max(0, Number(config.lateralDeadZonePx) || 14);
  const abs = Math.abs(Number(lateralPx) || 0);
  if (abs <= dead) return 0;
  return clamp01((abs - dead) / Math.max(8, tol - dead));
}

/** Soft click when the tip crosses the cue ball (lab feedback). */
export function playImpactTick() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 520;
    gain.gain.value = 0.0001;
    osc.connect(gain);
    gain.connect(ctx.destination);
    const t = ctx.currentTime;
    gain.gain.exponentialRampToValueAtTime(0.05, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    osc.start(t);
    osc.stop(t + 0.09);
    osc.onended = () => {
      try {
        ctx.close();
      } catch {
        /* ignore */
      }
    };
  } catch {
    /* ignore autoplay / unsupported */
  }
}
