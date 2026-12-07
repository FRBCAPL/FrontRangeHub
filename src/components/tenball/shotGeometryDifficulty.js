/**
 * Estimate lined-up shot difficulty (0…1) from table geometry at Lock Aim.
 * Used to pace power + hit meters. Higher = harder / faster meters.
 *
 * Intention: safeties / push-outs use a milder leave curve.
 * Shot type: banks / kicks / combos raise make difficulty.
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
 * Milder leave / safety / push-out pacing.
 * No cut-to-pocket make geometry — safeties were getting scored as hard makes.
 */
function estimateSafetyLeaveDifficulty(cue, ball, rails, extras = {}) {
  const kick = clamp(Math.floor(Number(rails) || 0), 0, 4);
  const objectRails = clamp(Math.floor(Number(extras.objectRails) || 0), 0, 4);
  if (!ball) {
    return clamp(0.4 + kick * 0.06 + (extras.isCombo ? 0.06 : 0), 0.3, 0.72);
  }
  const cueDist = Math.hypot(cue.x - ball.x, cue.y - ball.y);
  const distPart = clamp(cueDist / 420, 0, 1);
  const railPart = clamp(kick / 3, 0, 1);
  let d = clamp(0.2 + distPart * 0.28 + railPart * 0.16, 0.16, 0.58);
  if (extras.isCombo) d = clamp(d + 0.08, 0.16, 0.72);
  if (objectRails > 0) d = clamp(d + 0.04 + Math.min(objectRails, 2) * 0.03, 0.16, 0.72);
  return d;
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

/** Raise make difficulty for banks / kicks / combos. */
export function applyShotTypeModifier(baseDifficulty, {
  kind = 'direct',
  kickRails = 0,
  objectRails = 0,
  isCombo = false
} = {}) {
  let d = clamp(Number(baseDifficulty) || 0, 0, 1);
  const kick = clamp(Math.floor(Number(kickRails) || 0), 0, 4);
  const banks = clamp(Math.floor(Number(objectRails) || 0), 0, 4);
  const combo = Boolean(isCombo) || kind === 'combo';

  if (kick > 0 || kind === 'kick') {
    d += 0.1 + Math.min(kick || 1, 3) * 0.07;
  }
  if (combo) {
    d += 0.16;
  } else if (banks > 0 || kind === 'bank') {
    d += 0.08 + Math.min(banks || 1, 3) * 0.06;
  }
  return clamp(d, 0.08, 1);
}

/**
 * Tip english (draw / follow / side) makes the stroke harder to time.
 * Magnitude only — full tip can add ~0.35 to an otherwise easy line.
 */
export function applyEnglishModifier(baseDifficulty, english = 0) {
  const spin = clamp(Math.abs(Number(english) || 0), 0, 1);
  if (!(spin > 0)) return clamp(Number(baseDifficulty) || 0, 0.08, 1);
  return clamp(
    Number(baseDifficulty) + spin * 0.28 + spin * spin * 0.12,
    0.08,
    1
  );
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
 * @param {boolean} [opts.safetyIntent] Declared safety (8-Ball / Straight Pool).
 * @param {boolean} [opts.isPushOut] Push-out after break (9/10-Ball).
 * @param {boolean} [opts.allowNearestPocketFallback] Invent nearest pocket when no call.
 * @param {string|null} [opts.shotKind] 'direct'|'bank'|'kick'|'combo'
 * @param {number} [opts.objectRailsBeforePocket] Object-ball cushions before pocket
 * @param {boolean} [opts.isCombo]
 * @param {number} [opts.english] tip spin magnitude 0…1 (abs used)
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
  ownPocketId = null,
  safetyIntent = false,
  isPushOut = false,
  allowNearestPocketFallback = true,
  shotKind = null,
  objectRailsBeforePocket = 0,
  isCombo = false,
  english = 0
} = {}) {
  const rails = clamp(Math.floor(Number(railsBeforeObject) || 0), 0, 4);
  const objectRails = clamp(Math.floor(Number(objectRailsBeforePocket) || 0), 0, 4);
  const combo = Boolean(isCombo) || shotKind === 'combo';
  const typeExtras = {
    kind: shotKind || (rails > 0 ? 'kick' : combo ? 'combo' : objectRails > 0 ? 'bank' : 'direct'),
    kickRails: rails,
    objectRails,
    isCombo: combo
  };
  const withEnglish = (d) => applyEnglishModifier(d, english);

  if (isBreak) {
    return withEnglish(clamp(0.4 + rails * 0.05, 0.35, 0.72));
  }

  const cue = cueBall && Number.isFinite(cueBall.x) && Number.isFinite(cueBall.y)
    ? cueBall
    : null;
  if (!cue) return withEnglish(0.45);

  let ball = null;
  if (ballId != null) {
    ball = (balls || []).find((b) => b && b.id === ballId && b.visible && !b.pocketed) || null;
  }
  if (!ball) ball = pickAimedBall(cue, aimAngle, balls);

  // Intention: declared safety / push-out → leave curve (not a make).
  if (safetyIntent || isPushOut) {
    return withEnglish(estimateSafetyLeaveDifficulty(cue, ball, rails, typeExtras));
  }

  // One Pocket: only score a make when the aimed/called pocket is yours.
  // Otherwise treat as safety/leave — never invent a nearest-pocket make.
  if (isOnePocket) {
    const aimingOwnMake = Boolean(
      ownPocketId && pocketId && String(pocketId) === String(ownPocketId)
    );
    if (!aimingOwnMake) {
      return withEnglish(estimateSafetyLeaveDifficulty(cue, ball, rails, typeExtras));
    }
    const ownPocket = (pockets || []).find((p) => p && p.id === ownPocketId) || null;
    if (!ball || !ownPocket) {
      return withEnglish(estimateSafetyLeaveDifficulty(cue, ball, rails, typeExtras));
    }
    return withEnglish(applyShotTypeModifier(
      estimateMakeDifficulty(cue, ball, ownPocket, rails),
      typeExtras
    ));
  }

  if (!ball) {
    // No clear object on the line — treat as tougher (kick / safety / thin hope).
    return withEnglish(applyShotTypeModifier(
      clamp(0.55 + rails * 0.08, 0.42, 0.9),
      typeExtras
    ));
  }

  let pocket = null;
  if (pocketId) {
    pocket = (pockets || []).find((p) => p && p.id === pocketId) || null;
  }
  const canFallback = allowNearestPocketFallback && !safetyIntent && !isPushOut;
  if (!pocket && canFallback) pocket = nearestPocket(ball, pockets);
  if (!pocket) {
    // No called/aimed pocket — leave/contact difficulty, not an invented make.
    return withEnglish(estimateSafetyLeaveDifficulty(cue, ball, rails, typeExtras));
  }

  return withEnglish(applyShotTypeModifier(
    estimateMakeDifficulty(cue, ball, pocket, rails),
    typeExtras
  ));
}

export function shotDifficultyLabel(difficulty) {
  const d = clamp(Number(difficulty) || 0, 0, 1);
  if (d < 0.33) return 'Easy shot';
  if (d < 0.66) return 'Medium shot';
  return 'Hard shot';
}
