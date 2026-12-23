import { BALL_RADIUS } from '../constants.js';
import {
  FELT_BOTTOM,
  FELT_LEFT,
  FELT_RIGHT,
  FELT_TOP,
  getPocketCenters
} from '../engine/poolPhysics.js';

export const L = FELT_LEFT;
export const R = FELT_RIGHT;
export const U = FELT_TOP;
export const D = FELT_BOTTOM;
export const r = BALL_RADIUS;
export const pockets = getPocketCenters();
export const cx = (L + R) / 2;
export const cy = (U + D) / 2;
export const k = 2.54 / (R - L);
export const radius = r * k;

export function createRoomModel() {
  const balls = Array.from({ length: 16 }, (_, i) => ({
    id: i || 'cue',
    x: cx,
    y: cy,
    visible: false,
    pocketed: false,
    pocketedPocket: null,
    spinFollow: 0,
    spinSide: 0
  }));
  const game = {
    moving: false,
    angle: 0,
    tip: { tipX: 0, tipY: 0, radius: 0 },
    drops: [],
    placing: false,
    follow: null
  };
  return {
    balls,
    cue: balls[0],
    game,
    previous: balls.map(() => null),
    L,
    R,
    U,
    D,
    r,
    pockets,
    cx,
    cy,
    k,
    radius
  };
}

function ballIndex(source, cueBall) {
  if (source === cueBall || source?.id === 'cue' || source?.id === 0) return 0;
  const id = Number(source?.id);
  return Number.isInteger(id) ? id : -1;
}

export function applyProjection(model, projection, now) {
  if (!model || !projection) return;
  const sources = [projection.cueBall, ...(projection.balls || [])];
  const seen = new Set();
  for (const source of sources) {
    if (!source) continue;
    const index = ballIndex(source, projection.cueBall);
    const target = model.balls[index];
    if (!target) continue;
    seen.add(index);
    const visible = source.visible !== false && !source.pocketed;
    const before = model.previous[index];
    const wasVisible = Boolean(before?.visible);
    target.x = Number(source.x) || 0;
    target.y = Number(source.y) || 0;
    target.spinFollow = Number(source.spinFollow) || 0;
    target.spinSide = Number(source.spinSide) || 0;
    target.visible = visible;
    target.pocketed = Boolean(source.pocketed);
    target.pocketedPocket = source.pocketedPocket ?? null;
    if (before && wasVisible && visible) {
      const dx = target.x - before.x;
      const dy = target.y - before.y;
      if (dx || dy) model.roll?.(index, dx, dy, before);
    }
    if (before && wasVisible && !visible) {
      const dist = (pocket) => Math.hypot(pocket.x - target.x, pocket.y - target.y);
      const pocket = pockets.find((item) => item.id === target.pocketedPocket)
        || pockets.reduce((best, item) => (dist(item) < dist(best) ? item : best));
      model.game.drops.push({
        i: index,
        x: target.x,
        y: target.y,
        pocket,
        start: now
      });
    }
    model.previous[index] = {
      x: target.x,
      y: target.y,
      visible,
      spinFollow: target.spinFollow,
      spinSide: target.spinSide
    };
  }
  model.balls.forEach((ball, index) => {
    if (!seen.has(index)) ball.visible = false;
  });
}

export function worldToTable(point) {
  return {
    x: point.x / k + cx,
    y: point.z / k + cy
  };
}

export function tableToWorld(x, y, height = radius) {
  return {
    x: (x - cx) * k,
    y: height,
    z: (y - cy) * k
  };
}
