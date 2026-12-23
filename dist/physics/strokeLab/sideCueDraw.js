/** White sphere as a fraction of the spin-ball pad. Shared with the cue overlay. */
export const TIP_SPHERE_RATIO = 0.49;

export const CUE_BALL_URL = '/side-cue/cue-ball.png';
export const CUE_SHAFT_URL = '/side-cue/cue-shaft.png';

export function loadCuePhoto(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Horizontal shooter cue. Photo tip (top of the image) meets the ball;
 * the shaft runs left and thickens slightly toward the camera.
 */
export function drawHorizontalCue(ctx, photo, tipX, tipY, length, aimLift = 0) {
  if (!photo || length < 8) return;
  const tipThick = 14;
  const buttThick = 32;
  const slices = 24;
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(Math.PI / 2);
  for (let i = slices - 1; i >= 0; i -= 1) {
    const t0 = i / slices;
    const t1 = (i + 1) / slices;
    const thick = tipThick + (buttThick - tipThick) * ((t0 + t1) / 2);
    const sy = t0 * photo.height;
    const sh = Math.max(1, (t1 - t0) * photo.height);
    const shift = aimLift * (1 - t0) + t0 * 18;
    ctx.drawImage(
      photo,
      0,
      sy,
      photo.width,
      sh,
      -thick / 2 + shift,
      t0 * length,
      thick,
      Math.max(1, (t1 - t0) * length) + 0.8
    );
  }
  ctx.restore();
}
/**
 * Player view, looking down the cue. Leather tip and white ferrule at the ball,
 * maple shaft, then a wrap and a rubber bumper at the near end.
 */
export function drawPlayerCue(ctx, _photo, tipX, tipY, buttX, buttY) {
  const dx = buttX - tipX;
  const dy = buttY - tipY;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const along = (dist) => ({ x: tipX + ux * dist, y: tipY + uy * dist });
  const band = (d0, d1, w0, w1) => {
    const a = along(d0);
    const b = along(d1);
    ctx.beginPath();
    ctx.moveTo(a.x + px * w0 * 0.5, a.y + py * w0 * 0.5);
    ctx.lineTo(b.x + px * w1 * 0.5, b.y + py * w1 * 0.5);
    ctx.lineTo(b.x - px * w1 * 0.5, b.y - py * w1 * 0.5);
    ctx.lineTo(a.x - px * w0 * 0.5, a.y - py * w0 * 0.5);
    ctx.closePath();
  };
  const shade = (w) => {
    const g = ctx.createLinearGradient(
      tipX + px * w,
      tipY + py * w,
      tipX - px * w,
      tipY - py * w
    );
    return g;
  };

  const leatherR = 5.2;
  const ferruleW = 10.4;
  const ferruleEnd = 16;
  const joint = Math.max(ferruleEnd + 70, len * 0.64);
  const buttR = 7.4;
  const wrapStart = Math.min(len - 48, joint + 6);
  const wrapEnd = Math.max(wrapStart + 22, len - buttR);

  ctx.save();

  band(ferruleEnd, joint, ferruleW, 13);
  const wood = shade(8);
  wood.addColorStop(0, '#6a3c16');
  wood.addColorStop(0.22, '#d7b07a');
  wood.addColorStop(0.42, '#f0d7a4');
  wood.addColorStop(0.62, '#c49248');
  wood.addColorStop(1, '#5a3212');
  ctx.fillStyle = wood;
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  band(ferruleEnd, joint, 2, 2.6);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fill();
  ctx.restore();

  band(joint, wrapStart, 13.4, 14.2);
  const collar = shade(8);
  collar.addColorStop(0, '#3a3a3a');
  collar.addColorStop(0.35, '#d8d4cc');
  collar.addColorStop(0.7, '#8a8680');
  collar.addColorStop(1, '#2a2a2a');
  ctx.fillStyle = collar;
  ctx.fill();

  band(wrapStart, wrapEnd, 14.2, buttR * 2);
  const wrap = shade(9);
  wrap.addColorStop(0, '#1a1a1a');
  wrap.addColorStop(0.3, '#4a4a4a');
  wrap.addColorStop(0.55, '#2c2c2c');
  wrap.addColorStop(1, '#121212');
  ctx.fillStyle = wrap;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 6; i += 1) {
    const d = wrapStart + ((wrapEnd - wrapStart) * i) / 7;
    const p = along(d);
    ctx.beginPath();
    ctx.moveTo(p.x + px * (buttR - 0.6), p.y + py * (buttR - 0.6));
    ctx.lineTo(p.x - px * (buttR - 0.6), p.y - py * (buttR - 0.6));
    ctx.stroke();
  }

  const domeAt = along(leatherR);
  band(leatherR, ferruleEnd, ferruleW, ferruleW);
  const ferrule = shade(6);
  ferrule.addColorStop(0, '#8a8a8a');
  ferrule.addColorStop(0.3, '#ffffff');
  ferrule.addColorStop(0.55, '#f2f2f2');
  ferrule.addColorStop(1, '#8f8f8f');
  ctx.fillStyle = ferrule;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(domeAt.x, domeAt.y, leatherR, Math.PI, 0, false);
  ctx.closePath();
  const leather = ctx.createLinearGradient(
    domeAt.x + px * leatherR,
    domeAt.y + py * leatherR,
    domeAt.x - px * leatherR,
    domeAt.y - py * leatherR
  );
  leather.addColorStop(0, '#7a3e12');
  leather.addColorStop(0.45, '#e8bc80');
  leather.addColorStop(1, '#8a4c18');
  ctx.fillStyle = leather;
  ctx.fill();

  const buttAt = along(wrapEnd);
  ctx.beginPath();
  ctx.arc(buttAt.x, buttAt.y, buttR, 0, Math.PI, false);
  ctx.closePath();
  ctx.fillStyle = wrap;
  ctx.fill();

  ctx.restore();
}

export function cueHeadroom(ballSize) {
  const r = Math.max(0, ballSize) * TIP_SPHERE_RATIO;
  if (r < 8) return 0;
  return Math.round(ballSize * 0.5 + r + 16);
}

export function drawSpinSphere(ctx, cx, cy, r) {
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.96, r * 0.7, r * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();

  const body = ctx.createRadialGradient(
    cx - r * 0.38,
    cy - r * 0.46,
    r * 0.02,
    cx + r * 0.05,
    cy + r * 0.08,
    r
  );
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.16, '#fbfbfb');
  body.addColorStop(0.42, '#e4e4e4');
  body.addColorStop(0.7, '#b5b5b5');
  body.addColorStop(0.88, '#8a8a8a');
  body.addColorStop(1, '#5c5c5c');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
  ctx.clip();
  const shade = ctx.createLinearGradient(cx - r, cy, cx + r, cy + r * 0.4);
  shade.addColorStop(0, 'rgba(255,255,255,0.22)');
  shade.addColorStop(0.45, 'rgba(255,255,255,0)');
  shade.addColorStop(1, 'rgba(40,40,40,0.28)');
  ctx.fillStyle = shade;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();

  const spec = ctx.createRadialGradient(
    cx - r * 0.34,
    cy - r * 0.4,
    0,
    cx - r * 0.28,
    cy - r * 0.34,
    r * 0.16
  );
  spec.addColorStop(0, 'rgba(255,255,255,1)');
  spec.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spec;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Red aim dot on the cue ball. */
export function drawTipMark(ctx, cx, cy, r, tipX, tipY) {
  const nx = Math.max(-1, Math.min(1, tipX || 0));
  const ny = -Math.max(-1, Math.min(1, tipY || 0));
  const hx = cx + nx * r;
  const hy = cy + ny * r;
  const markR = Math.max(2.5, r * 0.07);

  ctx.save();
  ctx.beginPath();
  ctx.arc(hx + 0.4, hy + 0.6, markR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(80, 0, 0, 0.35)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx, hy, markR, 0, Math.PI * 2);
  ctx.fillStyle = '#e10600';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx - markR * 0.28, hy - markR * 0.32, markR * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.fill();
  ctx.restore();
}

function shaftQuad(ctx, x1, y1, w1, x2, y2, w2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len;
  const py = dx / len;
  ctx.beginPath();
  ctx.moveTo(x1 + px * w1 * 0.5, y1 + py * w1 * 0.5);
  ctx.lineTo(x2 + px * w2 * 0.5, y2 + py * w2 * 0.5);
  ctx.lineTo(x2 - px * w2 * 0.5, y2 - py * w2 * 0.5);
  ctx.lineTo(x1 - px * w1 * 0.5, y1 - py * w1 * 0.5);
  ctx.closePath();
  return { px, py, len };
}

/**
 * Even maple shaft. A narrow column cannot show a real shooter view,
 * so this stays a straight cue with a small leather tip.
 */
export function drawCueShaft(ctx, x1, y1, x2, y2, _shaftW, impactAlpha = 0) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const width = 12;
  const ferrule = 16;
  const woodX = x1 + ux * ferrule;
  const woodY = y1 + uy * ferrule;

  ctx.save();
  shaftQuad(ctx, x1 + 1, y1 + 1, width * 0.85, x2 + 2, y2 + 2, width * 0.85);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fill();

  const { px, py } = shaftQuad(ctx, woodX, woodY, width, x2, y2, width);
  const mx = (woodX + x2) / 2;
  const my = (woodY + y2) / 2;
  const wood = ctx.createLinearGradient(
    mx - px * width,
    my - py * width,
    mx + px * width,
    my + py * width
  );
  wood.addColorStop(0, '#5c3a16');
  wood.addColorStop(0.22, '#c49655');
  wood.addColorStop(0.48, '#f0d7a2');
  wood.addColorStop(0.62, '#d7ae6a');
  wood.addColorStop(1, '#4a2e10');
  ctx.fillStyle = wood;
  ctx.fill();

  shaftQuad(ctx, x1 + ux * 4, y1 + uy * 4, width * 0.92, woodX, woodY, width * 0.96);
  const ivory = ctx.createLinearGradient(
    x1 - px * width,
    y1 - py * width,
    x1 + px * width,
    y1 + py * width
  );
  ivory.addColorStop(0, '#d8d2c8');
  ivory.addColorStop(0.45, '#fffdf8');
  ivory.addColorStop(1, '#b3ada2');
  ctx.fillStyle = ivory;
  ctx.fill();

  const tipR = 5;
  const leather = ctx.createRadialGradient(x1 - 1.2, y1 - 1.4, 0, x1, y1, tipR);
  leather.addColorStop(0, '#f0d0a4');
  leather.addColorStop(0.6, '#c4843a');
  leather.addColorStop(1, '#6a3812');
  ctx.beginPath();
  ctx.arc(x1, y1, tipR, 0, Math.PI * 2);
  ctx.fillStyle = leather;
  ctx.fill();

  if (impactAlpha > 0.02) {
    ctx.beginPath();
    ctx.arc(x1, y1, tipR + 3, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 236, 180, ${0.85 * impactAlpha})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}
