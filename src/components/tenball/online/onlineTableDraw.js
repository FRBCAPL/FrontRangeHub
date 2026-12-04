/**
 * Online table draw — Predator felt + Enhanced-style phenolic ball sprites.
 * Presentation only (no GameSession host).
 */
import {
  TABLE_WIDTH,
  TABLE_HEIGHT,
  BALL_SIZE,
  BALL_RADIUS
} from '../constants.js';
import { drawMeaslesCueBall } from '../drawMeaslesCueBall.jsx';
import { getOnlineBallSprite, preloadOnlineBallSprites } from './onlineBallSprites.js';
import predatorTable from '../../PoolTableSVG/PredatorTable.png';
import frbcaplLogo from '../../../assets/logo.png';

export { TABLE_WIDTH, TABLE_HEIGHT };

const CUE_STICK_LENGTH = 170;

let tableImg = null;
let tableLoading = false;
let logoImg = null;
let logoLoading = false;
const waiters = new Set();

function notifyReady() {
  for (const fn of [...waiters]) {
    try {
      fn();
    } catch {
      /* ignore */
    }
  }
}

export function preloadOnlineTableArt(onReady) {
  if (typeof onReady === 'function') waiters.add(onReady);
  preloadOnlineBallSprites();
  if (!tableImg && !tableLoading) {
    tableLoading = true;
    const img = new Image();
    img.onload = () => {
      tableImg = img;
      tableLoading = false;
      notifyReady();
    };
    img.onerror = () => {
      tableLoading = false;
      notifyReady();
    };
    img.src = predatorTable;
  }
  if (!logoImg && !logoLoading) {
    logoLoading = true;
    const img = new Image();
    img.onload = () => {
      logoImg = img;
      logoLoading = false;
      notifyReady();
    };
    img.onerror = () => {
      logoLoading = false;
    };
    img.src = frbcaplLogo;
  }
  // Sprites are sync canvases — kick a redraw for callers.
  notifyReady();
  return () => {
    if (typeof onReady === 'function') waiters.delete(onReady);
  };
}

function paintLoadingPlaceholder(ctx, width, height) {
  const rail = Math.max(18, Math.min(width, height) * 0.08);
  ctx.fillStyle = '#1a1410';
  ctx.fillRect(0, 0, width, height);
  const railGrad = ctx.createLinearGradient(0, 0, width, height);
  railGrad.addColorStop(0, '#3a2a1c');
  railGrad.addColorStop(0.45, '#5a4330');
  railGrad.addColorStop(1, '#2a1e14');
  ctx.fillStyle = railGrad;
  ctx.fillRect(0, 0, width, height);
  const felt = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    Math.min(width, height) * 0.1,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.55
  );
  felt.addColorStop(0, '#1a6b3a');
  felt.addColorStop(0.55, '#0f4a28');
  felt.addColorStop(1, '#0a2f1a');
  ctx.fillStyle = felt;
  ctx.fillRect(rail, rail, width - rail * 2, height - rail * 2);
}

function cueStickGeometry(cue, angle) {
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

function drawCueStick(ctx, cue, angle, locked) {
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
  ctx.beginPath();
  ctx.arc(stick.buttX, stick.buttY, 6, 0, Math.PI * 2);
  ctx.fillStyle = locked ? '#ffd700' : '#3b2415';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = locked ? '#fff4b0' : 'rgba(255,255,255,0.45)';
  ctx.stroke();
  ctx.restore();
}

function drawObjectBall(ctx, ball) {
  const sprite = getOnlineBallSprite(ball.id);
  if (!sprite) return;
  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.rotate(ball.rotation || 0);
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sprite, -BALL_RADIUS, -BALL_RADIUS, BALL_SIZE, BALL_SIZE);
  ctx.restore();
}

function drawAimLine(ctx, cue, aimAngle, locked) {
  const len = 120;
  ctx.save();
  ctx.strokeStyle = locked ? 'rgba(0, 255, 0, 0.95)' : 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = locked ? 3.5 : 2.5;
  ctx.beginPath();
  ctx.moveTo(cue.x, cue.y);
  ctx.lineTo(
    cue.x + Math.cos(aimAngle) * len,
    cue.y + Math.sin(aimAngle) * len
  );
  ctx.stroke();
  ctx.restore();
}

export function drawOnlineTable(ctx, {
  table,
  aimAngle = null,
  showAim = false,
  aimLocked = false,
  english = 0,
  englishDirection = 0,
  width = TABLE_WIDTH,
  height = TABLE_HEIGHT
}) {
  ctx.clearRect(0, 0, width, height);

  if (tableImg) {
    ctx.drawImage(tableImg, 0, 0, width, height);
  } else {
    paintLoadingPlaceholder(ctx, width, height);
    preloadOnlineTableArt();
  }

  if (logoImg) {
    ctx.save();
    ctx.globalAlpha = 0.16;
    const logoWidth = TABLE_WIDTH * 0.305;
    const logoHeight = logoWidth * (logoImg.height / logoImg.width);
    const logoX = (TABLE_WIDTH - logoWidth) / 2;
    const logoY = (TABLE_HEIGHT - logoHeight) / 2;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
    ctx.shadowBlur = 4;
    ctx.drawImage(logoImg, logoX, logoY, logoWidth, logoHeight);
    ctx.restore();
  }

  if (!table) return;

  const balls = Array.isArray(table.balls) ? table.balls : [];
  for (const ball of balls) {
    if (!ball || ball.pocketed || ball.visible === false) continue;
    drawObjectBall(ctx, ball);
  }

  const cue = table.cueBall;
  if (cue && !cue.pocketed && cue.visible !== false) {
    drawMeaslesCueBall(ctx, cue, BALL_RADIUS);
    if (english) {
      ctx.save();
      ctx.strokeStyle = english > 0 ? 'rgba(76, 175, 80, 0.9)' : 'rgba(244, 67, 54, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cue.x, cue.y, BALL_RADIUS + 4, 0, Math.PI * 2);
      ctx.stroke();
      const tipX = cue.x + Math.cos(englishDirection * Math.PI / 180) * (BALL_RADIUS + 10);
      const tipY = cue.y + Math.sin(englishDirection * Math.PI / 180) * (BALL_RADIUS + 10);
      ctx.beginPath();
      ctx.fillStyle = '#f97316';
      ctx.arc(tipX, tipY, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (showAim && typeof aimAngle === 'number') {
      drawAimLine(ctx, cue, aimAngle, aimLocked);
      drawCueStick(ctx, cue, aimAngle, aimLocked);
    }
  }
}

/** Map pointer event to table coordinates. */
export function pointerToTable(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = TABLE_WIDTH / rect.width;
  const scaleY = TABLE_HEIGHT / rect.height;
  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY
  };
}
