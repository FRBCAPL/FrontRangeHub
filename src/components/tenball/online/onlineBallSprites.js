/**
 * Top-down ball sprites matching Enhanced phenolic colors / number plates.
 * Canvas-only — no Three.js required for online 2D table.
 */
import { BALL_COLORS } from '../enhanced/ballTextures.js';

const SPRITE_SIZE = 256;
const cache = new Map();
const urlCache = new Map();

function parseHex(hex) {
  const h = String(hex || '#cccccc').replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16)
  ];
}

function shade(hex, amount) {
  const [r, g, b] = parseHex(hex);
  const t = (c) => Math.max(0, Math.min(255, Math.round(c + amount)));
  return `rgb(${t(r)},${t(g)},${t(b)})`;
}

function paintNumberPlate(ctx, cx, cy, r, number) {
  const plate = ctx.createRadialGradient(cx - r * 0.18, cy - r * 0.22, r * 0.05, cx, cy, r);
  plate.addColorStop(0, '#ffffff');
  plate.addColorStop(0.55, '#f7f4ec');
  plate.addColorStop(1, '#efe8da');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = plate;
  ctx.fill();

  ctx.strokeStyle = 'rgba(20,20,22,0.55)';
  ctx.lineWidth = Math.max(1.2, r * 0.08);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2);
  ctx.stroke();

  const digits = String(number);
  const fontPx = Math.floor(r * (digits.length > 1 ? 1.15 : 1.35));
  ctx.font = `800 ${fontPx}px Arial Black, Impact, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1a1a1a';
  ctx.fillText(digits, cx, cy + fontPx * 0.04);
}

function buildBallCanvas(number) {
  const size = SPRITE_SIZE;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.48;
  const n = Number(number);
  const color = BALL_COLORS[n] || '#cccccc';
  const isStripe = n >= 9;
  const isEight = n === 8;

  // Contact shadow
  ctx.beginPath();
  ctx.ellipse(cx + 1, cy + r * 0.78, r * 0.78, r * 0.28, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (isStripe) {
    const base = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.1, cx, cy, r);
    base.addColorStop(0, '#ffffff');
    base.addColorStop(0.55, '#f4f1ea');
    base.addColorStop(1, '#d9d2c6');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    const band = r * 0.42;
    const stripeGrad = ctx.createLinearGradient(0, cy - band, 0, cy + band);
    stripeGrad.addColorStop(0, shade(color, 30));
    stripeGrad.addColorStop(0.45, color);
    stripeGrad.addColorStop(1, shade(color, -35));
    ctx.fillStyle = stripeGrad;
    ctx.fillRect(0, cy - band, size, band * 2);
  } else {
    const g = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.32, r * 0.08, cx, cy, r);
    g.addColorStop(0, shade(color, isEight ? 55 : 70));
    g.addColorStop(0.45, color);
    g.addColorStop(1, shade(color, isEight ? -20 : -45));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // Soft specular
  ctx.beginPath();
  ctx.arc(cx - r * 0.32, cy - r * 0.34, r * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.fill();

  paintNumberPlate(ctx, cx, cy, r * (String(n).length > 1 ? 0.34 : 0.38), n);

  // Rim
  ctx.beginPath();
  ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  return c;
}

export function getOnlineBallSprite(number) {
  const key = String(Number(number));
  if (cache.has(key)) return cache.get(key);
  const canvas = buildBallCanvas(number);
  cache.set(key, canvas);
  return canvas;
}

export function getOnlineBallSpriteUrl(number) {
  const key = String(Number(number));
  if (urlCache.has(key)) return urlCache.get(key);
  const canvas = getOnlineBallSprite(number);
  const url = canvas.toDataURL('image/png');
  urlCache.set(key, url);
  return url;
}

export function preloadOnlineBallSprites() {
  for (let i = 1; i <= 15; i += 1) {
    getOnlineBallSprite(i);
    getOnlineBallSpriteUrl(i);
  }
}
