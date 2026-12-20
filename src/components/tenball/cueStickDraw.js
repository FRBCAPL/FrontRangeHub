/**
 * Shared table cue stick — same drawing and grab targets as the live game.
 */
import { TABLE_WIDTH, TABLE_HEIGHT, BALL_RADIUS } from './constants.js';

export const CUE_STICK_LENGTH = 170;
export const CUE_BUTT_GRAB = 26;
export const CUE_SHAFT_GRAB = 18;

export function cueStickGeometry(cue, angle) {
  const backX = -Math.cos(angle);
  const backY = -Math.sin(angle);
  const tipX = cue.x + backX * (BALL_RADIUS + 4);
  const tipY = cue.y + backY * (BALL_RADIUS + 4);
  const room = (dir, start, limit) => {
    if (Math.abs(dir) < 0.001) return Infinity;
    return dir > 0 ? (limit - 6 - start) / dir : (6 - start) / dir;
  };
  const length = Math.max(42, Math.min(
    CUE_STICK_LENGTH,
    room(backX, tipX, TABLE_WIDTH),
    room(backY, tipY, TABLE_HEIGHT)
  ));
  return {
    tipX,
    tipY,
    buttX: tipX + backX * length,
    buttY: tipY + backY * length
  };
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export function cueStickHit(x, y, cue, angle) {
  const stick = cueStickGeometry(cue, angle);
  if (Math.hypot(x - stick.buttX, y - stick.buttY) <= CUE_BUTT_GRAB) return 'butt';
  if (distanceToSegment(x, y, stick.tipX, stick.tipY, stick.buttX, stick.buttY) <= CUE_SHAFT_GRAB) return 'shaft';
  return null;
}

function drawCueButtAimArrows(ctx, buttX, buttY, px, py, locked) {
  const reach = 12.5;
  const depth = 4.2;
  const half = 3.4;
  const drawChevron = (dirX, dirY) => {
    const tipX = buttX + dirX * reach;
    const tipY = buttY + dirY * reach;
    const baseX = tipX - dirX * depth;
    const baseY = tipY - dirY * depth;
    const wx = -dirY * half;
    const wy = dirX * half;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(baseX + wx, baseY + wy);
    ctx.lineTo(baseX - wx, baseY - wy);
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = locked ? 'rgba(255, 244, 176, 0.9)' : 'rgba(255, 255, 255, 0.82)';
  drawChevron(px, py);
  drawChevron(-px, -py);
}

export function drawCueStick(ctx, cue, angle, locked) {
  const stick = cueStickGeometry(cue, angle);
  const dx = stick.buttX - stick.tipX;
  const dy = stick.buttY - stick.tipY;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len;
  const py = dx / len;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(stick.tipX + px * 1.7, stick.tipY + py * 1.7);
  ctx.lineTo(stick.buttX + px * 3.4, stick.buttY + py * 3.4);
  ctx.lineTo(stick.buttX - px * 3.4, stick.buttY - py * 3.4);
  ctx.lineTo(stick.tipX - px * 1.7, stick.tipY - py * 1.7);
  ctx.closePath();
  const wood = ctx.createLinearGradient(stick.tipX, stick.tipY, stick.buttX, stick.buttY);
  wood.addColorStop(0, '#f4efe6');
  wood.addColorStop(0.05, '#f7f7f7');
  wood.addColorStop(0.1, '#e7c98a');
  wood.addColorStop(0.72, '#c4894a');
  wood.addColorStop(1, '#5c3317');
  ctx.fillStyle = wood;
  ctx.fill();
  ctx.lineWidth = 0.7;
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(stick.tipX, stick.tipY, 2.4, 0, Math.PI * 2);
  ctx.fillStyle = '#2f9ed8';
  ctx.fill();
  drawCueButtAimArrows(ctx, stick.buttX, stick.buttY, px, py, locked);
  ctx.beginPath();
  ctx.arc(stick.buttX, stick.buttY, 6, 0, Math.PI * 2);
  ctx.fillStyle = locked ? '#ffd700' : '#3b2415';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = locked ? '#fff4b0' : 'rgba(255,255,255,0.45)';
  ctx.stroke();
  ctx.restore();
}
