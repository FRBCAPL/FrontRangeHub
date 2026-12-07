/**
 * Heuristic: after a 9/10-Ball break, is the legal first ball awkward enough
 * that a push-out is the smarter choice?
 */
import { BALL_RADIUS } from '../constants.js';
import { estimateShotDifficulty } from '../shotGeometryDifficulty.js';

/** Best natural make on the lowest ball at/above this → recommend push. */
export const PUSH_RECOMMEND_DIFFICULTY = 0.58;

/**
 * True if another ball sits on the cue→object segment (simple blocker test).
 * @param {{x:number,y:number}} cue
 * @param {{x:number,y:number,id?:number}} target
 * @param {object[]} balls
 */
export function pathBlocked(cue, target, balls) {
  if (!cue || !target) return false;
  const dx = target.x - cue.x;
  const dy = target.y - cue.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const clearance = BALL_RADIUS * 2.15;
  for (const ball of balls || []) {
    if (!ball || !ball.visible || ball.pocketed) continue;
    if (ball.id === target.id) continue;
    if (typeof ball.id !== 'number') continue;
    const px = ball.x - cue.x;
    const py = ball.y - cue.y;
    const ahead = px * ux + py * uy;
    if (ahead <= BALL_RADIUS || ahead >= len - BALL_RADIUS) continue;
    const cross = Math.abs(px * uy - py * ux);
    if (cross < clearance) return true;
  }
  return false;
}

/**
 * @param {object} opts
 * @param {{x:number,y:number}|null} opts.cueBall
 * @param {object[]} opts.balls
 * @param {number|null|undefined} opts.lowestId
 * @param {{id:string,x:number,y:number}[]} [opts.pockets]
 * @returns {{ recommend: boolean, difficulty: number|null, blocked: boolean, reason: string|null }}
 */
export function assessPushOutNeed({
  cueBall = null,
  balls = [],
  lowestId = null,
  pockets = []
} = {}) {
  const cue = cueBall && Number.isFinite(cueBall.x) && Number.isFinite(cueBall.y)
    ? cueBall
    : null;
  if (!cue || lowestId == null) {
    return { recommend: false, difficulty: null, blocked: false, reason: null };
  }

  const lowest = (balls || []).find(
    (b) => b && b.id === lowestId && b.visible && !b.pocketed
  );
  if (!lowest) {
    return { recommend: false, difficulty: null, blocked: false, reason: null };
  }

  const blocked = pathBlocked(cue, lowest, balls);
  const difficulty = estimateShotDifficulty({
    cueBall: cue,
    balls,
    ballId: lowestId,
    pockets,
    allowNearestPocketFallback: true,
    isBreak: false,
    safetyIntent: false,
    isPushOut: false
  });

  if (blocked) {
    return {
      recommend: true,
      difficulty,
      blocked: true,
      reason: 'blocked'
    };
  }
  if (difficulty >= PUSH_RECOMMEND_DIFFICULTY) {
    return {
      recommend: true,
      difficulty,
      blocked: false,
      reason: 'hard'
    };
  }
  return { recommend: false, difficulty, blocked: false, reason: null };
}
