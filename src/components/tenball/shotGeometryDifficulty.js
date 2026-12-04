/**
 * Estimate lined-up shot difficulty (0…1) from table geometry at Lock Aim.
 * Used to pace power + hit meters. Higher = harder / faster meters.
 */
import { BALL_RADIUS } from './constants.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function ghostBall(ball, target) {
  const dx = ball.x - target.x;
  const dy = ball.y - target.y;
  const dist = Math.hypot(dx, dy) || 1;
  return {
    x: ball.x + (dx / dist) * BALL_RADIUS * 2,
    y: ball.y + (dy / dist) * BALL_RADIUS * 2
  };
}

/** Cut angle in radians: 0 = straight-in, larger = thinner. */
export function cutAngle(cue, ball, target) {
  const toBall = Math.atan2(ball.y - cue.y, ball.x - cue.x);
  const toTarget = Math.atan2(target.y - ball.y, target.x - ball.x);
  let diff = Math.abs(toBall - toTarget);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  return diff;
}

function nearestPocket(ball, pockets) {
  let best = null;
  let nearest = Infinity;
  (pockets || []).forEach((pocket) => {
    if (!pocket || !Number.isFinite(pocket.x) || !Number.isFinite(pocket.y)) return;
    const dist = Math.hypot(pocket.x - ball.x, pocket.y - ball.y);
    if (dist < nearest) {
      nearest = dist;
      best = pocket;
    }
  });
  return best;
}

/** First live object ball near the aim ray (fallback when no call / aimed id). */
function pickAimedBall(cue, aimAngle, balls) {
  if (!Number.isFinite(aimAngle)) return null;
  const dirX = Math.cos(aimAngle);
  const dirY = Math.sin(aimAngle);
  let best = null;
  let bestScore = Infinity;
  (balls || []).forEach((ball) => {
    if (!ball || !ball.visible || ball.pocketed || typeof ball.id !== 'number') return;
    const dx = ball.x - cue.x;
    const dy = ball.y - cue.y;
    const ahead = dx * dirX + dy * dirY;
    if (ahead < BALL_RADIUS) return;
    const cross = Math.abs(dx * dirY - dy * dirX);
    if (cross > BALL_RADIUS * 2.4) return;
    const score = ahead + cross * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = ball;
    }
  });
  return best;
}

/**
 * Milder leave / safety pacing (One Pocket when not shooting your pocket).
 * No cut-to-pocket make geometry — safeties were getting scored as hard makes.
 */
function estimateSafetyLeaveDifficulty(cue, ball, rails) {
  if (!ball) {
    return clamp(0.4 + rails * 0.06, 0.3, 0.68);
  }
  const cueDist = Math.hypot(cue.x - ball.x, cue.y - ball.y);
  const distPart = clamp(cueDist / 420, 0, 1);
  const railPart = clamp(rails / 3, 0, 1);
  return clamp(0.2 + distPart * 0.28 + railPart * 0.16, 0.16, 0.58);
}

function estimateMakeDifficulty(cue, ball, pocket, rails) {
  const ghost = ghostBall(ball, pocket);
  const cut = cutAngle(cue, ball, pocket);
  const cueDist = Math.hypot(cue.x - ghost.x, cue.y - ghost.y);
  const objectTravel = Math.hypot(ball.x - pocket.x, ball.y - pocket.y);

  // cut ~0 straight, ~1.05 very thin; distances normalized to table scale.
  const cutPart = clamp(cut / 1.05, 0, 1);
  const distPart = clamp((cueDist + objectTravel) / 520, 0, 1);
  const railPart = clamp(rails / 3, 0, 1);

  return clamp(cutPart * 0.55 + distPart * 0.3 + railPart * 0.25, 0.08, 1);
}

/**
 * @param {object} opts
 * @param {{x:number,y:number}} [opts.cueBall]
 * @param {object[]} [opts.balls]
 * @param {number} [opts.aimAngle]
 * @param {number|null} [opts.ballId]
 * @param {string|null} [opts.pocketId]
 * @param {{id:string,x:number,y:number}[]} [opts.pockets]
 * @param {number} [opts.railsBeforeObject]
 * @param {boolean} [opts.isBreak]
 * @param {boolean} [opts.isOnePocket] When true, no nearest-pocket make fallback;
 *   full make curve only if pocketId matches ownPocketId.
 * @param {string|null} [opts.ownPocketId] Shooter's scoring pocket (One Pocket).
 * @returns {number} 0…1
 */
export function estimateShotDifficulty({
  cueBall = null,
  balls = [],
  aimAngle = 0,
  ballId = null,
  pocketId = null,
  pockets = [],
  railsBeforeObject = 0,
  isBreak = false,
  isOnePocket = false,
  ownPocketId = null
} = {}) {
  const rails = clamp(Math.floor(Number(railsBeforeObject) || 0), 0, 4);

  if (isBreak) {
    return clamp(0.4 + rails * 0.05, 0.35, 0.72);
  }

  const cue = cueBall && Number.isFinite(cueBall.x) && Number.isFinite(cueBall.y)
    ? cueBall
    : null;
  if (!cue) return 0.45;

  let ball = null;
  if (ballId != null) {
    ball = (balls || []).find((b) => b && b.id === ballId && b.visible && !b.pocketed) || null;
  }
  if (!ball) ball = pickAimedBall(cue, aimAngle, balls);

  // One Pocket: only score a make when the aimed/called pocket is yours.
  // Otherwise treat as safety/leave — never invent a nearest-pocket make.
  if (isOnePocket) {
    const aimingOwnMake = Boolean(
      ownPocketId && pocketId && String(pocketId) === String(ownPocketId)
    );
    if (!aimingOwnMake) {
      return estimateSafetyLeaveDifficulty(cue, ball, rails);
    }
    const ownPocket = (pockets || []).find((p) => p && p.id === ownPocketId) || null;
    if (!ball || !ownPocket) {
      return estimateSafetyLeaveDifficulty(cue, ball, rails);
    }
    return estimateMakeDifficulty(cue, ball, ownPocket, rails);
  }

  if (!ball) {
    // No clear object on the line — treat as tougher (kick / safety / thin hope).
    return clamp(0.55 + rails * 0.08, 0.42, 0.9);
  }

  let pocket = null;
  if (pocketId) {
    pocket = (pockets || []).find((p) => p && p.id === pocketId) || null;
  }
  if (!pocket) pocket = nearestPocket(ball, pockets);
  if (!pocket) return clamp(0.5 + rails * 0.06, 0.4, 0.85);

  return estimateMakeDifficulty(cue, ball, pocket, rails);
}

export function shotDifficultyLabel(difficulty) {
  const d = clamp(Number(difficulty) || 0, 0, 1);
  if (d < 0.33) return 'Easy shot';
  if (d < 0.66) return 'Medium shot';
  return 'Hard shot';
}
