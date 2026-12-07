/**
 * Phone / short-landscape readability helpers.
 * Visual only — never changes BALL_RADIUS / physics.
 */
import { BALL_RADIUS, BALL_SIZE } from './constants.js';

const CLARITY_MQ = '(max-width: 960px), (orientation: landscape) and (max-height: 560px)';

export function readMobileClarity() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia(CLARITY_MQ).matches;
  } catch {
    return false;
  }
}

/** Subscribe to clarity media changes; returns unsubscribe. */
export function subscribeMobileClarity(onChange) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mq = window.matchMedia(CLARITY_MQ);
  const fire = () => onChange(Boolean(mq.matches));
  fire();
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', fire);
    return () => mq.removeEventListener('change', fire);
  }
  mq.addListener(fire);
  return () => mq.removeListener(fire);
}

/** Visual ball radius for drawing (physics stays BALL_RADIUS). */
export function clarityBallRadius(clarity) {
  return clarity ? BALL_RADIUS * 1.2 : BALL_RADIUS;
}

export function clarityBallDrawSize(clarity) {
  return clarity ? BALL_SIZE * 1.2 : BALL_SIZE;
}

/**
 * Dark rim so balls separate from blue felt on small screens.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} radius
 */
export function drawBallRim(ctx, x, y, radius) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius + 0.85, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.88)';
  ctx.lineWidth = 1.75;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, radius + 0.35, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.restore();
}

/**
 * Large upright number badge (ignores ball rotation so digits stay readable).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number|string} id
 * @param {number} radius
 */
export function drawBallNumberBadge(ctx, x, y, id, radius) {
  if (id == null || id === 'cue' || id === 0) return;
  const label = String(id);
  const fontPx = Math.max(9, Math.round(radius * 1.55));
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${fontPx}px system-ui, Segoe UI, sans-serif`;
  ctx.lineWidth = Math.max(2.2, fontPx * 0.22);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
  ctx.fillStyle = '#ffffff';
  ctx.strokeText(label, x, y + 0.3);
  ctx.fillText(label, x, y + 0.3);
  ctx.restore();
}

/**
 * Stronger “must hit / called” ring for small screens.
 */
export function drawClarityTargetRing(ctx, x, y, radius) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius + 3.2, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, radius + 2.4, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0, 255, 90, 0.95)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([]);
  ctx.stroke();
  ctx.restore();
}
