import * as THREE from 'three';

function canvas(width, height = width) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return element;
}

function hash(x, y, seed = 0) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function noise(x, y, seed = 0) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, seed);
  const b = hash(x0 + 1, y0, seed);
  const c = hash(x0, y0 + 1, seed);
  const d = hash(x0 + 1, y0 + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (d - a) * ux * uy * 0 + ((a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy) - (a + (b - a) * ux + (c - a) * uy + (d - a) * ux * uy * 0);
}

function fbm(x, y, seed = 0) {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  for (let i = 0; i < 5; i += 1) {
    value += amplitude * noise(x * frequency, y * frequency, seed + i);
    amplitude *= 0.5;
    frequency *= 2.03;
  }
  return value;
}

function finishTexture(element, { srgb = true, repeat = [1, 1], anisotropy = 8 } = {}) {
  const texture = new THREE.CanvasTexture(element);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.anisotropy = anisotropy;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Tournament worsted cloth: smooth at distance, fine weave up close. */
export function createClothTextures(size = 1024, base = [28, 92, 156]) {
  const color = canvas(size);
  const rough = canvas(size);
  const normal = canvas(size);
  const c = color.getContext('2d');
  const r = rough.getContext('2d');
  const n = normal.getContext('2d');
  const colorData = c.createImageData(size, size);
  const roughData = r.createImageData(size, size);
  const normalData = n.createImageData(size, size);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      const broad = fbm(x / size * 3, y / size * 3, 1) - 0.5;
      const groom = Math.sin((x / size) * Math.PI * 18 + fbm(x / 90, y / 90, 2) * 2) * 0.5;
      const weaveX = Math.sin((x / size) * Math.PI * 2 * 180);
      const weaveY = Math.sin((y / size) * Math.PI * 2 * 180);
      const weave = (weaveX * 0.55 + weaveY * 0.45) * 0.5;
      const variation = broad * 7 + groom * 1.4 + weave * 2.2;

      colorData.data[i] = Math.max(0, Math.min(255, base[0] + variation));
      colorData.data[i + 1] = Math.max(0, Math.min(255, base[1] + variation * 1.1));
      colorData.data[i + 2] = Math.max(0, Math.min(255, base[2] + variation * 1.2));
      colorData.data[i + 3] = 255;

      const rv = 218 + weave * 8 + broad * 10;
      roughData.data[i] = rv;
      roughData.data[i + 1] = rv;
      roughData.data[i + 2] = rv;
      roughData.data[i + 3] = 255;

      const nx = 128 + weaveX * 7 + (fbm(x / 20, y / 20, 4) - 0.5) * 6;
      const ny = 128 + weaveY * 5 + groom * 3;
      normalData.data[i] = nx;
      normalData.data[i + 1] = ny;
      normalData.data[i + 2] = 255;
      normalData.data[i + 3] = 255;
    }
  }
  c.putImageData(colorData, 0, 0);
  r.putImageData(roughData, 0, 0);
  n.putImageData(normalData, 0, 0);

  return {
    map: finishTexture(color, { repeat: [3, 1.5] }),
    roughnessMap: finishTexture(rough, { srgb: false, repeat: [3, 1.5] }),
    normalMap: finishTexture(normal, { srgb: false, repeat: [3, 1.5] })
  };
}

export function createWoodTextures(size = 1024, palette = 'walnut') {
  const color = canvas(size);
  const rough = canvas(size);
  const ctx = color.getContext('2d');
  const rctx = rough.getContext('2d');
  const data = ctx.createImageData(size, size);
  const rdata = rctx.createImageData(size, size);

  const colors = {
    walnut: { dark: [43, 25, 15], light: [68, 40, 24] },
    maple: { dark: [196, 164, 112], light: [232, 207, 158] },
    butt: { dark: [42, 22, 13], light: [91, 49, 27] }
  }[palette];

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      const u = x / size;
      const v = y / size;
      const warp = fbm(u * 3, v * 5, 7) * 0.025;
      const grain = Math.sin((v + warp) * Math.PI * 2 * 18 + Math.sin(u * 7) * 1.2);
      const fine = Math.sin((v + warp) * Math.PI * 2 * 90) * 0.08;
      const pores = hash(Math.floor(x / 2), Math.floor(y / 3), 9) > 0.965 ? -0.25 : 0;
      let t = 0.5 + grain * 0.08 + fine + pores * 0.4 + (fbm(u * 12, v * 12, 3) - 0.5) * 0.18;
      t = Math.max(0, Math.min(1, t));
      data.data[i] = colors.dark[0] + (colors.light[0] - colors.dark[0]) * t;
      data.data[i + 1] = colors.dark[1] + (colors.light[1] - colors.dark[1]) * t;
      data.data[i + 2] = colors.dark[2] + (colors.light[2] - colors.dark[2]) * t;
      data.data[i + 3] = 255;
      const rv = 92 + (1 - t) * 35 + (pores < 0 ? 40 : 0);
      rdata.data[i] = rv;
      rdata.data[i + 1] = rv;
      rdata.data[i + 2] = rv;
      rdata.data[i + 3] = 255;
    }
  }
  ctx.putImageData(data, 0, 0);
  rctx.putImageData(rdata, 0, 0);
  return {
    map: finishTexture(color),
    roughnessMap: finishTexture(rough, { srgb: false })
  };
}

export function createFloorTextures(size = 512) {
  const color = canvas(size);
  const ctx = color.getContext('2d');
  const data = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      const n = fbm(x / 40, y / 40, 11);
      const speck = hash(x, y, 5) * 8;
      const value = 28 + n * 16 + speck;
      data.data[i] = value;
      data.data[i + 1] = value + 1;
      data.data[i + 2] = value + 3;
      data.data[i + 3] = 255;
    }
  }
  ctx.putImageData(data, 0, 0);
  return finishTexture(color, { repeat: [6, 6] });
}

export function createLeatherTexture(size = 256) {
  const color = canvas(size);
  const ctx = color.getContext('2d');
  const data = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      const n = fbm(x / 8, y / 8, 21);
      const chalk = hash(x, y, 22) > 0.82 ? 35 : 0;
      data.data[i] = 48 + n * 35 + chalk * 0.6;
      data.data[i + 1] = 78 + n * 40 + chalk;
      data.data[i + 2] = 112 + n * 45 + chalk * 1.2;
      data.data[i + 3] = 255;
    }
  }
  ctx.putImageData(data, 0, 0);
  return finishTexture(color);
}

export { fbm, noise };
