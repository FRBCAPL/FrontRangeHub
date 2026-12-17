function strokePath(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.stroke();
}

function goesIn(points) {
  return points.some((point) => point.pocketed);
}

function pocketOf(points, pockets) {
  const hit = points.find((point) => point.pocketed);
  if (!hit || !pockets?.length) return null;
  let best = null;
  let bestDist = 48;
  pockets.forEach((pocket) => {
    const dist = Math.hypot(hit.x - pocket.x, hit.y - pocket.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = pocket;
    }
  });
  return best;
}

function headsToward(points, pocket) {
  if (!pocket || points.length < 2) return false;
  const start = points[0];
  const end = points[points.length - 1];
  const travel = Math.hypot(end.x - start.x, end.y - start.y);
  if (travel < 28) return false;
  const toX = pocket.x - start.x;
  const toY = pocket.y - start.y;
  const toLen = Math.hypot(toX, toY) || 1;
  const align = ((end.x - start.x) / travel) * (toX / toLen)
    + ((end.y - start.y) / travel) * (toY / toLen);
  const endDist = Math.hypot(end.x - pocket.x, end.y - pocket.y);
  const startDist = Math.hypot(start.x - pocket.x, start.y - pocket.y);
  return align > 0.82 && endDist + 18 < startDist;
}

/**
 * primary-full: the shot, a called ball, or a one-pocket path to your pocket.
 * pocket: a ball that falls.
 * quiet: every other moving ball. Still the full path, in that ball's color.
 * hide: object paths on the break.
 */
export function classifyObjectPath(ballId, points, options) {
  const { firstObjectId, breaking, calledBall, ownPocket, pockets } = options;
  if (breaking) return 'hide';
  const idNum = Number(ballId);
  const called = calledBall != null && Number.isFinite(idNum) && idNum === Number(calledBall);
  const first = String(ballId) === String(firstObjectId);
  const made = goesIn(points);
  const madePocket = made ? pocketOf(points, pockets) : null;
  const ownMake = Boolean(ownPocket && madePocket && madePocket.id === ownPocket.id);
  const towardOwn = Boolean(ownPocket && headsToward(points, ownPocket));
  if (called || ownMake || towardOwn || first) return 'primary-full';
  if (made) return 'pocket';
  return 'quiet';
}

function paintObjectPath(ctx, trajectory, role) {
  const points = trajectory.points;
  if (points.length < 2) return;
  ctx.save();
  ctx.strokeStyle = trajectory.color;
  ctx.lineWidth = trajectory.dashed ? 2.25 : (role === 'primary-full' ? 2.4 : 2);
  ctx.globalAlpha = role === 'quiet' ? 0.7 : (role === 'pocket' ? 0.8 : 0.92);
  ctx.setLineDash(trajectory.dashed ? [7, 5] : []);
  strokePath(ctx, points);
  ctx.restore();

  if (role !== 'pocket' && role !== 'primary-full') return;
  const pocketed = trajectory.points.find((point) => point.pocketed);
  if (!pocketed) return;
  ctx.save();
  ctx.fillStyle = '#00ff00';
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(pocketed.x, pocketed.y, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function paintCuePath(ctx, points, { aimLocked, breaking, angle, fallbackLength }) {
  const first = points[0];
  if (!first) return;
  const last = points[points.length - 1] || first;
  const segLen = Math.hypot(last.x - first.x, last.y - first.y);
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = aimLocked ? 3 : 2;
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.9;
  if (points.length < 2 || segLen < 20) {
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    ctx.lineTo(
      first.x + Math.cos(angle) * fallbackLength,
      first.y + Math.sin(angle) * fallbackLength
    );
    ctx.stroke();
  } else {
    strokePath(ctx, points);
  }
  ctx.restore();

  const hit = points.find((point, index) => index > 0 && point.collision);
  if (!hit || breaking) return;
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.arc(hit.x, hit.y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const ROLE_ORDER = { quiet: 0, pocket: 1, 'primary-full': 2 };

/**
 * Paint each predicted path in full. The break keeps the cue line only.
 */
export function paintAimTrajectories(ctx, trajectories, options) {
  if (!trajectories) return;
  const layers = [];
  Object.entries(trajectories).forEach(([ballId, trajectory]) => {
    if (ballId === 'cue' || !trajectory?.points || trajectory.points.length <= 3) return;
    const role = classifyObjectPath(ballId, trajectory.points, {
      ...options,
      firstObjectId: trajectories.firstObjectId
    });
    if (role === 'hide') return;
    layers.push({ trajectory, role });
  });
  layers.sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
  layers.forEach(({ trajectory, role }) => paintObjectPath(ctx, trajectory, role));

  const cue = trajectories.cue;
  if (cue?.points?.length) {
    paintCuePath(ctx, cue.points, options);
  }
}
