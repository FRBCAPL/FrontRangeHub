/**
 * Procedural pool-ball albedos with geodesic number spots + resin finish maps.
 * Spots are stamped in sphere-space so they wrap (not flat plates).
 */
import * as THREE from 'three';

/** Standard American / WPA colors — slightly richer for PBR. */
export const BALL_COLORS = {
  1: '#f2c200',
  2: '#1a4f9e',
  3: '#d01818',
  4: '#5a288c',
  5: '#e0680c',
  6: '#1a7a38',
  7: '#6e1a28',
  8: '#0e0e10',
  9: '#f2c200',
  10: '#1a4f9e',
  11: '#d01818',
  12: '#5a288c',
  13: '#e0680c',
  14: '#1a7a38',
  15: '#6e1a28'
};

function parseHex(hex) {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16)
  ];
}

/** Deterministic 2D hash noise in [0,1]. */
function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function valueNoise(x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0);
  const b = hash2(x0 + 1, y0);
  const c = hash2(x0, y0 + 1);
  const d = hash2(x0 + 1, y0 + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x, y) {
  let v = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < 4; i += 1) {
    v += a * valueNoise(x * f, y * f);
    a *= 0.5;
    f *= 2.05;
  }
  return v;
}

/** Flat artwork for one number inlay (sampled into the geodesic stamp). */
function makeNumberArtwork(number) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.48;

  // Soft plate with slight radial cream gradient (phenolic look)
  const plate = ctx.createRadialGradient(cx - r * 0.18, cy - r * 0.22, r * 0.05, cx, cy, r);
  plate.addColorStop(0, '#ffffff');
  plate.addColorStop(0.55, '#f7f4ec');
  plate.addColorStop(1, '#efe8da');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = plate;
  ctx.fill();

  // Inner lip / print ring
  const ringR = r * 0.80;
  ctx.strokeStyle = 'rgba(20,20,22,0.92)';
  ctx.lineWidth = Math.max(2.5, size * 0.011);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, ringR, -Math.PI * 0.78, -Math.PI * 0.22);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, ringR, Math.PI * 0.22, Math.PI * 0.78);
  ctx.stroke();

  const digits = String(number);
  const fontPx = Math.floor(r * (digits.length > 1 ? 1.02 : 1.20));
  ctx.font = `800 ${fontPx}px Arial Black, Impact, Haettenschweiler, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const ty = cy + fontPx * 0.05;

  // Bold but not crushed — soft charcoal reads better under clearcoat than pure void-black
  const ink = '#1a1a1a';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = Math.max(5, fontPx * 0.09);
  ctx.strokeText(digits, cx, ty);
  const o = Math.max(1.2, fontPx * 0.025);
  for (let dy = -o; dy <= o; dy += o) {
    for (let dx = -o; dx <= o; dx += o) {
      ctx.fillText(digits, cx + dx, ty + dy);
    }
  }
  ctx.fillText(digits, cx, ty);

  // Gentle crush: keep mid anti-alias, only push very dark pixels toward ink
  const art = ctx.getImageData(0, 0, size, size);
  const d = art.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    const lum = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    if (lum < 90) {
      d[i] = 26;
      d[i + 1] = 26;
      d[i + 2] = 26;
    }
  }
  return art;
}

function tangentFrame(ax, ay, az) {
  let ux = 0;
  let uy = 0;
  let uz = -1;
  if (Math.abs(ax * ux + ay * uy + az * uz) > 0.9) {
    ux = 0;
    uy = 1;
    uz = 0;
  }
  let rx = ay * uz - az * uy;
  let ry = az * ux - ax * uz;
  let rz = ax * uy - ay * ux;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen;
  ry /= rLen;
  rz /= rLen;
  ux = ry * az - rz * ay;
  uy = rz * ax - rx * az;
  uz = rx * ay - ry * ax;
  return { rx, ry, rz, ux, uy, uz };
}

/**
 * Stamp a geodesic disc onto sphere ImageData.
 * @param {{ data: Uint8ClampedArray, width: number, height: number } | null} artwork
 * @param {[number, number, number]} rgb fallback solid color when artwork is null
 * @param {{ softEdge?: number, roughnessImg?: ImageData, roughInside?: number }} [opts]
 */
function stampGeodesicDisc(img, size, axis, sinAlpha, artwork, rgb, opts = {}) {
  const data = img.data;
  const rough = opts.roughnessImg ? opts.roughnessImg.data : null;
  const softStart = opts.softEdge ?? 0.86;
  const [ax0, ay0, az0] = axis;
  const aLen = Math.hypot(ax0, ay0, az0) || 1;
  const ax = ax0 / aLen;
  const ay = ay0 / aLen;
  const az = az0 / aLen;
  const alpha = Math.asin(Math.min(0.99, sinAlpha));
  const cosAlpha = Math.cos(alpha);
  const scale = Math.sin(alpha);
  const { rx, ry, rz, ux, uy, uz } = tangentFrame(ax, ay, az);
  const art = artwork ? artwork.data : null;
  const artW = artwork ? artwork.width : 0;
  const artH = artwork ? artwork.height : 0;

  for (let j = 0; j < size; j += 1) {
    const v = (j + 0.5) / size;
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    for (let i = 0; i < size; i += 1) {
      const u = (i + 0.5) / size;
      const theta = u * Math.PI * 2;
      const x = -Math.cos(theta) * sinPhi;
      const y = cosPhi;
      const z = Math.sin(theta) * sinPhi;

      const dot = x * ax + y * ay + z * az;
      if (dot < cosAlpha) continue;

      const px = x - ax * dot;
      const py = y - ay * dot;
      const pz = z - az * dot;
      const sx = (px * rx + py * ry + pz * rz) / scale;
      const sy = (px * ux + py * uy + pz * uz) / scale;
      if (sx * sx + sy * sy > 1.02) continue;

      const di = (j * size + i) * 4;
      const rr = Math.sqrt(sx * sx + sy * sy);
      const edge = rr > softStart
        ? Math.max(0, 1 - (rr - softStart) / (1.02 - softStart))
        : 1;

      let r;
      let g;
      let b;
      if (art) {
        const axp = Math.max(0, Math.min(artW - 1, ((sx * 0.5 + 0.5) * (artW - 1)) | 0));
        const ayp = Math.max(0, Math.min(artH - 1, ((sy * 0.5 + 0.5) * (artH - 1)) | 0));
        const ai = (ayp * artW + axp) * 4;
        r = art[ai];
        g = art[ai + 1];
        b = art[ai + 2];
      } else {
        // Measles / solid disc — slight center brighten
        const lift = 1 - rr * 0.12;
        r = (rgb[0] * lift) | 0;
        g = (rgb[1] * lift) | 0;
        b = (rgb[2] * lift) | 0;
      }
      data[di] = (r * edge + data[di] * (1 - edge)) | 0;
      data[di + 1] = (g * edge + data[di + 1] * (1 - edge)) | 0;
      data[di + 2] = (b * edge + data[di + 2] * (1 - edge)) | 0;

      if (rough && opts.roughInside != null) {
        const rv = opts.roughInside;
        rough[di] = (rv * edge + rough[di] * (1 - edge)) | 0;
        rough[di + 1] = rough[di];
        rough[di + 2] = rough[di];
      }
    }
  }
}

function stampMeaslesDots(img, size, roughnessImg) {
  const sinA = 0.21;
  const red = [208, 26, 26];
  const axes = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1]
  ];
  for (const axis of axes) {
    stampGeodesicDisc(img, size, axis, sinA, null, red, {
      softEdge: 0.82,
      roughnessImg,
      roughInside: 48
    });
  }
}

/** Phenolic resin micro-grain + soft mottling into albedo (+ optional roughness). */
function applyResinGrain(img, size, strength, roughnessImg, baseRough) {
  const data = img.data;
  const rough = roughnessImg ? roughnessImg.data : null;
  for (let j = 0; j < size; j += 1) {
    for (let i = 0; i < size; i += 1) {
      const di = (j * size + i) * 4;
      const n1 = fbm(i * 0.045, j * 0.045);
      const n2 = fbm(i * 0.18 + 40, j * 0.18 + 11);
      const grain = (n1 - 0.5) * strength + (n2 - 0.5) * strength * 0.35;
      data[di] = Math.max(0, Math.min(255, data[di] + grain * 255));
      data[di + 1] = Math.max(0, Math.min(255, data[di + 1] + grain * 255));
      data[di + 2] = Math.max(0, Math.min(255, data[di + 2] + grain * 220));
      if (rough) {
        const r = baseRough + (n2 - 0.5) * 28 + (n1 - 0.5) * 12;
        rough[di] = Math.max(0, Math.min(255, r));
        rough[di + 1] = rough[di];
        rough[di + 2] = rough[di];
        rough[di + 3] = 255;
      }
      data[di + 3] = 255;
    }
  }
}

function fillSolid(ctx, size, hex) {
  const [r, g, b] = parseHex(hex);
  // Slight vertical bias so solids don’t read as flat paint chips
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, `rgb(${Math.min(255, r + 18)},${Math.min(255, g + 14)},${Math.min(255, b + 10)})`);
  grad.addColorStop(0.45, hex);
  grad.addColorStop(1, `rgb(${Math.max(0, r - 14)},${Math.max(0, g - 12)},${Math.max(0, b - 10)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
}

function fillStripe(ctx, size, stripeHex) {
  const [sr0, sg0, sb0] = parseHex(stripeHex);
  const top = size * 0.295;
  const h = size * 0.41;
  const edge = Math.max(8, (size * 0.02) | 0);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const wr = 246;
  const wg = 242;
  const wb = 232;

  for (let j = 0; j < size; j += 1) {
    // Softstep weight into the colored band
    let w = 0;
    if (j >= top && j <= top + h) w = 1;
    else if (j >= top - edge && j < top) {
      const t = (j - (top - edge)) / edge;
      w = t * t * (3 - 2 * t);
    } else if (j > top + h && j <= top + h + edge) {
      const t = 1 - (j - (top + h)) / edge;
      w = t * t * (3 - 2 * t);
    }
    // Mild vertical shading inside the band
    const bandT = h > 0 ? (j - top) / h : 0.5;
    const shade = w > 0 ? 1 + (0.5 - Math.min(1, Math.max(0, bandT))) * 0.1 : 1;
    const sr = Math.min(255, (sr0 * shade) | 0);
    const sg = Math.min(255, (sg0 * shade) | 0);
    const sb = Math.min(255, (sb0 * shade) | 0);
    for (let i = 0; i < size; i += 1) {
      const di = (j * size + i) * 4;
      d[di] = (sr * w + wr * (1 - w)) | 0;
      d[di + 1] = (sg * w + wg * (1 - w)) | 0;
      d[di + 2] = (sb * w + wb * (1 - w)) | 0;
      d[di + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * @param {{ size?: number }} [opts] — demo uses 768; play path uses 384 to keep main thread responsive
 * @returns {{ map: THREE.CanvasTexture, roughnessMap: THREE.CanvasTexture }}
 */
export function makeBallTexture(spec, renderer, opts = {}) {
  // 768: sharper for G0 demo; play uses 384 so enabling Enhanced does not freeze the UI
  const size = Math.max(128, Number(opts.size) || 768);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  const roughC = document.createElement('canvas');
  roughC.width = size;
  roughC.height = size;
  const roughCtx = roughC.getContext('2d', { willReadFrequently: true });
  roughCtx.fillStyle = '#3a3a3a';
  roughCtx.fillRect(0, 0, size, size);

  const color = spec.base
    || (spec.number != null ? BALL_COLORS[spec.number] : '#cccccc');
  const stripeColor = spec.stripe || color;

  if (spec.kind === 'cue') {
    const g = ctx.createRadialGradient(size * 0.42, size * 0.38, 0, size * 0.5, size * 0.5, size * 0.72);
    g.addColorStop(0, '#fffcf5');
    g.addColorStop(0.55, '#f3eee4');
    g.addColorStop(1, '#e8e0d4');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  } else if (spec.kind === 'solid') {
    fillSolid(ctx, size, color);
  } else {
    fillStripe(ctx, size, stripeColor);
  }

  let img = ctx.getImageData(0, 0, size, size);
  let roughImg = roughCtx.getImageData(0, 0, size, size);
  const grain = spec.kind === 'cue' ? 0.028 : 0.038;
  const baseRough = spec.kind === 'cue' ? 36 : 52;
  applyResinGrain(img, size, grain, roughImg, baseRough);

  if (spec.kind === 'cue') {
    stampMeaslesDots(img, size, roughImg);
  }

  if (spec.number != null) {
    const art = makeNumberArtwork(spec.number);
    stampGeodesicDisc(img, size, [1, 0, 0], 0.43, art, null, {
      softEdge: 0.9,
      roughnessImg: roughImg,
      roughInside: 110
    });
    stampGeodesicDisc(img, size, [-1, 0, 0], 0.43, art, null, {
      softEdge: 0.9,
      roughnessImg: roughImg,
      roughInside: 110
    });
  }

  ctx.putImageData(img, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const aniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = aniso;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = aniso;
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.needsUpdate = true;

  return { map, roughnessMap };
}

export function makeRadialSpriteTexture(inner, outer, rgb, renderer) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, inner * size, size / 2, size / 2, outer * size);
  g.addColorStop(0, `rgba(${rgb},1)`);
  g.addColorStop(0.25, `rgba(${rgb},0.7)`);
  g.addColorStop(0.55, `rgba(${rgb},0.18)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Brighter pool-hall ceiling env for clearcoat reflections. */
export function makeCeilingEnv(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070c);

  const dim = new THREE.MeshBasicMaterial({ color: 0x10141c });
  const box = new THREE.Mesh(new THREE.BoxGeometry(28, 28, 28), dim);
  box.geometry.scale(-1, 1, 1);
  scene.add(box);

  const bright = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const warm = new THREE.MeshBasicMaterial({ color: 0xffe2b8 });
  const cool = new THREE.MeshBasicMaterial({ color: 0xc8d8ff });

  const panels = [
    [0, 10.2, 0, 12, 3.6, bright],
    [-5.5, 10.0, 3.5, 5, 1.8, warm],
    [5.5, 10.0, -3.2, 5, 1.8, warm],
    [0, 10.1, 7.2, 4, 1.4, cool],
    [-7.5, 9.6, -5, 2.4, 1.2, bright],
    [7.5, 9.6, 5, 2.4, 1.2, bright]
  ];
  for (const [x, y, z, w, d, mat] of panels) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    p.position.set(x, y, z);
    p.rotation.x = Math.PI / 2;
    scene.add(p);
  }

  // Predator-blue felt bounce so reflections pick up table color
  const bounce = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({ color: 0x1a5a9a })
  );
  bounce.position.set(0, -9, 0);
  bounce.rotation.x = -Math.PI / 2;
  scene.add(bounce);

  // Dark wood rail accents in env
  const railMat = new THREE.MeshBasicMaterial({ color: 0x2a2218 });
  for (const [x, z, w, d] of [[0, -8.2, 14, 0.6], [0, 8.2, 14, 0.6], [-8.2, 0, 0.6, 10], [8.2, 0, 0.6, 10]]) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), railMat);
    r.position.set(x, -8.7, z);
    r.rotation.x = -Math.PI / 2;
    scene.add(r);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(scene, 0.02).texture;
  pmrem.dispose();
  return env;
}
