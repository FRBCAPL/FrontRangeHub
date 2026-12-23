import * as THREE from 'three';

export const BALL_COLORS = Object.freeze({
  1: '#e3b505',
  2: '#164a9c',
  3: '#c3212b',
  4: '#54247f',
  5: '#df6a12',
  6: '#16723a',
  7: '#6d1d2b',
  8: '#151517',
  9: '#e3b505',
  10: '#164a9c',
  11: '#c3212b',
  12: '#54247f',
  13: '#df6a12',
  14: '#16723a',
  15: '#6d1d2b'
});

function hexToRgb(hex) {
  const value = hex.replace('#', '');
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16)
  ];
}

function numberArtwork(number) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;
  const radius = size * 0.47;

  const gradient = ctx.createRadialGradient(c - radius * 0.2, c - radius * 0.25, radius * 0.05, c, c, radius);
  gradient.addColorStop(0, '#fffdf7');
  gradient.addColorStop(0.7, '#f4efe4');
  gradient.addColorStop(1, '#e7dfd0');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(c, c, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(35, 32, 28, 0.85)';
  ctx.lineWidth = size * 0.012;
  ctx.beginPath();
  ctx.arc(c, c, radius * 0.82, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c, c, radius * 0.82, Math.PI * 0.18, Math.PI * 0.82);
  ctx.stroke();

  const text = String(number);
  const fontSize = Math.floor(radius * (text.length > 1 ? 1.02 : 1.22));
  ctx.font = `700 ${fontSize}px "Arial", "Helvetica", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = number === 8 ? '#111111' : '#1b1b1b';
  ctx.fillText(text, c, c + fontSize * 0.04);
  return ctx.getImageData(0, 0, size, size);
}

function stampDisc(image, rough, size, axis, angularRadius, artwork, color, roughValue) {
  const [ax, ay, az] = axis;
  const cosLimit = Math.cos(angularRadius);
  let ux = 0;
  let uy = 1;
  let uz = 0;
  if (Math.abs(ay) > 0.9) {
    ux = 1;
    uy = 0;
  }
  let rx = ay * uz - az * uy;
  let ry = az * ux - ax * uz;
  let rz = ax * uy - ay * ux;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl;
  ry /= rl;
  rz /= rl;
  ux = ry * az - rz * ay;
  uy = rz * ax - rx * az;
  uz = rx * ay - ry * ax;

  const scale = Math.sin(angularRadius);
  for (let j = 0; j < size; j += 1) {
    const phi = ((j + 0.5) / size) * Math.PI;
    for (let i = 0; i < size; i += 1) {
      const theta = ((i + 0.5) / size) * Math.PI * 2;
      const x = Math.cos(theta) * Math.sin(phi);
      const y = Math.cos(phi);
      const z = Math.sin(theta) * Math.sin(phi);
      const dot = x * ax + y * ay + z * az;
      if (dot < cosLimit) continue;
      const px = x - ax * dot;
      const py = y - ay * dot;
      const pz = z - az * dot;
      const sx = (px * rx + py * ry + pz * rz) / scale;
      const sy = (px * ux + py * uy + pz * uz) / scale;
      const rr = Math.hypot(sx, sy);
      if (rr > 1.01) continue;
      const edge = rr > 0.94 ? Math.max(0, 1 - (rr - 0.94) / 0.07) : 1;
      const index = (j * size + i) * 4;
      let rgb = color;
      if (artwork) {
        const tx = Math.max(0, Math.min(artwork.width - 1, Math.floor((sx * 0.5 + 0.5) * (artwork.width - 1))));
        const ty = Math.max(0, Math.min(artwork.height - 1, Math.floor((0.5 - sy * 0.5) * (artwork.height - 1))));
        const ai = (ty * artwork.width + tx) * 4;
        if (artwork.data[ai + 3] < 8) continue;
        rgb = [artwork.data[ai], artwork.data[ai + 1], artwork.data[ai + 2]];
      }
      for (let k = 0; k < 3; k += 1) {
        image.data[index + k] = rgb[k] * edge + image.data[index + k] * (1 - edge);
      }
      if (rough && roughValue != null) {
        const value = roughValue * edge + rough.data[index] * (1 - edge);
        rough.data[index] = value;
        rough.data[index + 1] = value;
        rough.data[index + 2] = value;
      }
    }
  }
}

export function createBallTexture(id, size = 1024) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d');

  const isCue = id === 'cue';
  const number = isCue ? null : Number(id);
  const stripe = number >= 9;

  if (isCue) {
    ctx.fillStyle = '#f2eee5';
  } else if (stripe) {
    ctx.fillStyle = '#f1ede3';
  } else {
    ctx.fillStyle = BALL_COLORS[number];
  }
  ctx.fillRect(0, 0, size, size);

  if (stripe) {
    const rgb = hexToRgb(BALL_COLORS[number]);
    const image = ctx.getImageData(0, 0, size, size);
    const top = size * 0.30;
    const bottom = size * 0.70;
    const feather = size * 0.012;
    for (let y = 0; y < size; y += 1) {
      let weight = 0;
      if (y >= top && y <= bottom) weight = 1;
      else if (y > top - feather && y < top) weight = (y - (top - feather)) / feather;
      else if (y > bottom && y < bottom + feather) weight = 1 - (y - bottom) / feather;
      if (weight <= 0) continue;
      for (let x = 0; x < size; x += 1) {
        const index = (y * size + x) * 4;
        for (let k = 0; k < 3; k += 1) {
          image.data[index + k] = rgb[k] * weight + image.data[index + k] * (1 - weight);
        }
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  roughCtx.fillStyle = isCue ? 'rgb(28,28,28)' : 'rgb(34,34,34)';
  roughCtx.fillRect(0, 0, size, size);

  const image = ctx.getImageData(0, 0, size, size);
  const rough = roughCtx.getImageData(0, 0, size, size);

  // Very subtle resin variation.
  for (let i = 0; i < image.data.length; i += 4) {
    const variation = (Math.sin(i * 0.00037) + Math.sin(i * 0.00091)) * 0.8;
    image.data[i] = Math.max(0, Math.min(255, image.data[i] + variation));
    image.data[i + 1] = Math.max(0, Math.min(255, image.data[i + 1] + variation));
    image.data[i + 2] = Math.max(0, Math.min(255, image.data[i + 2] + variation));
  }

  if (isCue) {
    const axes = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (const axis of axes) stampDisc(image, rough, size, axis, 0.19, null, [184, 32, 36], 42);
  } else {
    const art = numberArtwork(number);
    stampDisc(image, rough, size, [1, 0, 0], 0.43, art, null, 58);
    // Opposite marking is rotated so it reads upright from the other side.
    const flipped = document.createElement('canvas');
    flipped.width = art.width;
    flipped.height = art.height;
    const fctx = flipped.getContext('2d');
    fctx.putImageData(art, 0, 0);
    stampDisc(image, rough, size, [-1, 0, 0], 0.43, fctx.getImageData(0, 0, art.width, art.height), null, 58);
  }

  ctx.putImageData(image, 0, 0);
  roughCtx.putImageData(rough, 0, 0);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 8;
  roughnessMap.needsUpdate = true;

  return { map, roughnessMap };
}
