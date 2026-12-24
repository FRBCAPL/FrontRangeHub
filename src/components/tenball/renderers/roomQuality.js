export const ROOM_QUALITY_PROFILES = {
  Eco: { motion: 0.75, aim: 0.75, still: 1, aniso: 2, floor: 0.75 },
  Balanced: { motion: 1, aim: 1, still: 1.5, aniso: 4, floor: 1 },
  High: { motion: 1, aim: 1, still: 1.5, aniso: 8, floor: 1 },
  Ultra: { motion: 1.5, aim: 1.5, still: 2, aniso: 16, floor: 1 }
};

export function computeRoomBufferSize({
  width,
  height,
  dpr = 1,
  factor = 1,
  eco = false,
  max = 8192,
  maxW = 8192,
  maxH = 8192
} = {}) {
  const cssW = Math.max(1, Number(width) || 1);
  const cssH = Math.max(1, Number(height) || 1);
  const pixelRatio = Number(dpr) || 1;
  const px = eco ? Math.min(pixelRatio, 1, 1920 / cssW) : pixelRatio;
  const scale = Math.min(
    px * factor,
    Math.min(max, maxW) / cssW,
    Math.min(max, maxH) / cssH
  );
  return {
    width: Math.max(1, Math.round(cssW * scale)),
    height: Math.max(1, Math.round(cssH * scale)),
    scale
  };
}

export function nextEcoAdapt(adapt, floor, averageMs) {
  if (!(floor < 1)) return 1;
  const current = Number(adapt) || 1;
  if (averageMs > 34) return Math.min(1, Math.max(floor, current * 0.91));
  if (averageMs < 21) return Math.min(1, Math.max(floor, current * 1.06));
  return Math.min(1, Math.max(floor, current));
}

export function createRoomQuality(env, canvas, host) {
  const { renderer, scene } = env;
  const gl = renderer.getContext();
  if (!gl) throw new Error('WebGL context unavailable');
  const [maxW, maxH] = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  const max = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
  const maps = new Set();
  scene.traverse((object) => {
    if (object.material?.map?.image?.width >= 512) maps.add(object.material.map);
  });
  let profile = ROOM_QUALITY_PROFILES.Balanced;
  let adapt = 1;
  let lastActivity = 0;
  let settled = false;
  let motionSamples = 0;

  function size() {
    return {
      width: Math.max(1, host.clientWidth || canvas.clientWidth || 1),
      height: Math.max(1, host.clientHeight || canvas.clientHeight || 1)
    };
  }

  function resize(factor) {
    const { width, height } = size();
    const next = computeRoomBufferSize({
      width,
      height,
      dpr: window.devicePixelRatio || 1,
      factor,
      eco: profile === ROOM_QUALITY_PROFILES.Eco,
      max,
      maxW,
      maxH
    });
    if (canvas.width === next.width && canvas.height === next.height) return next;
    renderer.setSize(next.width, next.height, false);
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    return next;
  }

  function select(name) {
    profile = ROOM_QUALITY_PROFILES[name] || ROOM_QUALITY_PROFILES.Balanced;
    adapt = 1;
    settled = false;
    motionSamples = 0;
    const value = Math.min(profile.aniso, renderer.capabilities.getMaxAnisotropy());
    for (const map of maps) {
      if (map.anisotropy !== value) {
        map.anisotropy = value;
        map.needsUpdate = true;
      }
    }
    lastActivity = performance.now();
    return resize(profile.still);
  }

  function active(now, moving, frames) {
    lastActivity = now;
    settled = false;
    if (!moving) {
      adapt = 1;
      motionSamples = 0;
    } else if (profile.floor < 1) {
      motionSamples += 1;
      if (motionSamples >= 48 && motionSamples % 48 === 0 && frames?.length) {
        const sample = frames.slice(-48);
        const ms = sample.reduce((sum, value) => sum + value, 0) / sample.length;
        adapt = nextEcoAdapt(adapt, profile.floor, ms);
      }
    }
    return resize(moving ? profile.motion * adapt : profile.aim);
  }

  function refine(now) {
    if (settled || now - lastActivity < 240 || profile.still === profile.aim) return false;
    settled = true;
    resize(profile.still);
    return true;
  }

  function snapshot() {
    return {
      width: canvas.width,
      height: canvas.height,
      settled,
      adapt,
      motionSamples,
      still: profile.still,
      aim: profile.aim
    };
  }

  return { select, active, refine, resize, snapshot };
}
