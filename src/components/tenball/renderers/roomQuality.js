const profiles = {
  Eco: { motion: 0.75, aim: 0.75, still: 1, aniso: 2, floor: 0.75 },
  Balanced: { motion: 1, aim: 1, still: 1.5, aniso: 4, floor: 1 },
  High: { motion: 1, aim: 1, still: 1.5, aniso: 8, floor: 1 },
  Ultra: { motion: 1.5, aim: 1.5, still: 2, aniso: 16, floor: 1 }
};

export function createRoomQuality(env, canvas, host) {
  const { renderer, scene } = env;
  const gl = renderer.getContext();
  const [maxW, maxH] = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  const max = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
  const maps = new Set();
  scene.traverse((object) => {
    if (object.material?.map?.image?.width >= 512) maps.add(object.material.map);
  });
  let profile = profiles.Balanced;
  let adapt = 1;
  let lastFrame = 0;
  let settled = false;

  function size() {
    return {
      width: Math.max(1, host.clientWidth || canvas.clientWidth || 1),
      height: Math.max(1, host.clientHeight || canvas.clientHeight || 1)
    };
  }

  function resize(factor) {
    const { width, height } = size();
    const dpr = window.devicePixelRatio || 1;
    const px = profile === profiles.Eco ? Math.min(dpr, 1, 1920 / width) : dpr;
    const scale = Math.min(
      px * factor,
      Math.min(max, maxW) / width,
      Math.min(max, maxH) / height
    );
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    if (canvas.width === w && canvas.height === h) return;
    renderer.setSize(w, h, false);
    canvas.style.width = '100%';
    canvas.style.height = '100%';
  }

  function select(name) {
    profile = profiles[name] || profiles.Balanced;
    adapt = 1;
    settled = false;
    const value = Math.min(profile.aniso, renderer.capabilities.getMaxAnisotropy());
    for (const map of maps) {
      if (map.anisotropy !== value) {
        map.anisotropy = value;
        map.needsUpdate = true;
      }
    }
    resize(profile.still);
  }

  function active(now, moving, frames) {
    lastFrame = now;
    settled = false;
    if (!moving) adapt = 1;
    else if (profile.floor < 1 && frames.length >= 48 && frames.length % 48 === 0) {
      const ms = frames.slice(-48).reduce((sum, value) => sum + value, 0) / 48;
      adapt = Math.min(1, Math.max(profile.floor, adapt * (ms > 34 ? 0.91 : ms < 21 ? 1.06 : 1)));
    }
    resize(moving ? profile.motion * adapt : profile.aim);
  }

  function refine(now) {
    if (settled || now - lastFrame < 240 || profile.still === profile.aim) return false;
    settled = true;
    resize(profile.still);
    return true;
  }

  return { select, active, refine, resize };
}
