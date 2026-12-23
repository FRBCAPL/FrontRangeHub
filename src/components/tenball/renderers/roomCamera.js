import * as T from 'three';

const V = T.Vector3;
const clamp = T.MathUtils.clamp;

export function createRoomCamera(env, host) {
  let view = 'high';
  let zoom = 1;
  // Square to the Play Pool table: long rails left-to-right, kitchen on the left.
  let yaw = 0;
  let pitch = 0.82;
  let tilt = 0.135;
  let topYaw = 0;
  let heading = 0;
  let smooth = 0;
  const target = new V();
  env.target = target;

  function cameraMode(next, resetHeading = false) {
    if (next === 'top') topYaw = 0;
    if (next === 'orbit' && view !== 'orbit') yaw = heading;
    if (next === 'orbit' && view === 'top') pitch = 1.28;
    if (next === 'high') {
      yaw = 0;
      pitch = 0.82;
    }
    if (resetHeading && (next === 'top' || next === 'high')) heading = 0;
    view = next;
    zoom = 1;
    smooth = performance.now() + 700;
  }

  function update(dt, now, cue, angle, instant = false) {
    const camera = env.camera;
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    camera.aspect = width / height;
    const overhead = view === 'top';
    const low = view === 'low';
    const t = instant || now >= smooth
      ? 1
      : 1 - Math.exp(-Math.min(dt, Math.max(0, now - smooth + 700)) / 110);
    const goal = low ? Math.atan2(-Math.cos(angle), -Math.sin(angle)) : overhead ? topYaw : yaw;
    heading += Math.atan2(Math.sin(goal - heading), Math.cos(goal - heading)) * t;
    const at = new V(0, 0, 0);
    const eye = new V();
    let fov = 43;
    if (low) {
      const origin = cue;
      const dir = new V(Math.cos(angle), 0, Math.sin(angle));
      eye.copy(origin).addScaledVector(dir, -0.51 / zoom);
      eye.y = cue.y + tilt / zoom;
      if (env.stick?.visible) {
        const shaft = new V(1, 0, 0).applyQuaternion(env.stick.quaternion);
        eye.y = Math.max(eye.y, env.stick.position.y + 0.075 + (0.51 / zoom) * shaft.y / Math.max(0.6, Math.hypot(shaft.x, shaft.z)));
      }
      at.copy(origin).addScaledVector(dir, 0.39);
      at.y = 0.073;
      fov = 58;
    } else {
      const p = overhead ? Math.PI / 2 : pitch;
      const y = overhead ? heading : yaw;
      const side = width > 980 ? 0.755 : 0.72;
      const w = 1.45 * Math.abs(Math.cos(y)) + 0.77 * Math.abs(Math.sin(y));
      const h = 0.77 * Math.abs(Math.cos(y)) + 1.45 * Math.abs(Math.sin(y));
      const vertical = overhead ? clamp(1 - (2 * 125) / height, 0.44, 0.73) : 0.73;
      const fit = Math.max(w / (camera.aspect * side), (h * Math.sin(p)) / vertical);
      const dist = (fit / Math.tan((fov * Math.PI) / 360) + h * Math.cos(p) * 0.63) / zoom;
      eye.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(dist);
      at.y = -0.075;
    }
    camera.position.lerp(eye, t);
    target.lerp(at, t);
    camera.fov += (fov - camera.fov) * t;
    if (overhead || (low && t < 1)) {
      if (overhead && Math.hypot(camera.position.x, camera.position.z) < 1e-6) camera.position.y = eye.y;
      const d = camera.position.clone().sub(target);
      camera.rotation.set(-Math.atan2(d.y, Math.hypot(d.x, d.z)), heading, 0, 'YXZ');
    } else {
      camera.lookAt(target);
      heading = Math.atan2(camera.position.x - target.x, camera.position.z - target.z);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (env.fixture) env.fixture.visible = camera.position.y < 0.82;
    return t < 1;
  }

  function orbitBy(dx, dy) {
    if (view === 'top') {
      topYaw -= dx * 0.007;
      zoom = 1;
      smooth = 0;
      return;
    }
    if (view !== 'orbit') cameraMode('orbit');
    yaw -= dx * 0.007;
    pitch = clamp(pitch + dy * 0.006, 0.22, 1.55);
  }

  function zoomBy(deltaY) {
    zoom = clamp(zoom * Math.exp(-deltaY * 0.001), 0.7, view === 'low' ? 1.6 : 2.1);
  }

  return {
    cameraMode,
    update,
    orbitBy,
    zoomBy,
    getView: () => view,
    getHeading: () => heading
  };
}
