/**
 * Table reading for the shot coach.
 * Advice comes from ball positions, never from the player's current aim line.
 */
import { BALL_RADIUS } from '../constants.js';

const MAX_MAKE_CUT = 1.15;

export const liveBalls = (balls) => (balls || []).filter((ball) => (
  ball && ball.visible !== false && !ball.pocketed && typeof ball.id === 'number'
));

const angleDiff = (a, b) => {
  let diff = Math.abs(a - b);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  return diff;
};

export function pathClear(ax, ay, bx, by, balls, ignoreIds, radius) {
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy);
  if (!(dist > 1)) return true;
  const dirX = dx / dist;
  const dirY = dy / dist;
  const reach = radius * 2 - 0.4;
  return !liveBalls(balls).some((ball) => {
    if (ignoreIds.has(ball.id)) return false;
    const along = (ball.x - ax) * dirX + (ball.y - ay) * dirY;
    if (along <= radius || along >= dist - radius) return false;
    const miss = Math.hypot(ball.x - (ax + dirX * along), ball.y - (ay + dirY * along));
    return miss < reach;
  });
}

export function firstPathBlocker(ax, ay, bx, by, balls, ignoreIds, radius) {
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy);
  if (!(dist > 1)) return null;
  const dirX = dx / dist;
  const dirY = dy / dist;
  const reach = radius * 2 - 0.4;
  let best = null;
  liveBalls(balls).forEach((ball) => {
    if (ignoreIds.has(ball.id)) return;
    const along = (ball.x - ax) * dirX + (ball.y - ay) * dirY;
    if (along <= radius || along >= dist - radius) return;
    const miss = Math.hypot(ball.x - (ax + dirX * along), ball.y - (ay + dirY * along));
    if (miss >= reach) return;
    if (!best || along < best.along) best = { id: ball.id, along };
  });
  return best;
}

function ghostFor(ball, pocket, radius) {
  const dx = pocket.x - ball.x;
  const dy = pocket.y - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  return {
    x: ball.x - (dx / len) * radius * 2,
    y: ball.y - (dy / len) * radius * 2
  };
}

/** Pockets the cue could reach, where another ball is sitting on the object line. */
export function coveredMakePockets(cue, ball, balls, pockets, radius = BALL_RADIUS) {
  if (!cue || !ball) return [];
  const ignore = new Set([ball.id]);
  const covers = [];
  (pockets || []).forEach((pocket) => {
    const ghost = ghostFor(ball, pocket, radius);
    if (!pathClear(cue.x, cue.y, ghost.x, ghost.y, balls, ignore, radius)) return;
    const aimAngle = Math.atan2(ghost.y - cue.y, ghost.x - cue.x);
    const send = Math.atan2(pocket.y - ball.y, pocket.x - ball.x);
    if (angleDiff(aimAngle, send) > MAX_MAKE_CUT) return;
    const blocker = firstPathBlocker(ball.x, ball.y, pocket.x, pocket.y, balls, ignore, radius);
    if (blocker) covers.push({ pocketId: pocket.id, blockerId: blocker.id });
  });
  return covers;
}

export function readCoachTable(cue, ball, balls, pockets, radius = BALL_RADIUS) {
  if (!cue || !ball) {
    return { directOpen: false, directBlockerId: null, covers: [] };
  }
  const blocker = firstPathBlocker(
    cue.x,
    cue.y,
    ball.x,
    ball.y,
    balls,
    new Set([ball.id]),
    radius
  );
  return {
    directOpen: !blocker,
    directBlockerId: blocker?.id ?? null,
    covers: coveredMakePockets(cue, ball, balls, pockets, radius)
  };
}
