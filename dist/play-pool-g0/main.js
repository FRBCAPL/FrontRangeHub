/**
 * Play Pool G0/G1 — Three.js visuals driven by shipping poolPhysics.
 * Uses simulateFrame / applyStrike from engine (not GameSession / Classic Canvas).
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeCeilingEnv, BALL_COLORS } from './ballTextures.js';
import { createBall } from './createBall.js';
import { buildTable } from './table.js';
import { inspectionLineup } from './rackLayout.js';
import {
  simulateFrame,
  applyStrike
} from '/src/components/tenball/engine/poolPhysics.js';
import {
  TABLE_WIDTH,
  TABLE_HEIGHT,
  BALL_RADIUS,
  MAX_SHOT_SPEED,
  englishFromControl,
  KITCHEN_RIGHT,
  FOOT_SPOT_X,
  FOOT_SPOT_Y
} from '/src/components/tenball/constants.js';
import {
  createEightBallRack,
  GAME_EIGHT
} from '/src/components/tenball/gameRules.js';

const TABLE_W = TABLE_WIDTH;
const TABLE_H = TABLE_HEIGHT;
const BALL_R = BALL_RADIUS;

const app = document.getElementById('app');
const fpsEl = document.getElementById('fps');
const msEl = document.getElementById('ms');
const dprEl = document.getElementById('dpr');
const modeEl = document.getElementById('mode');

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  alpha: false
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
app.insertBefore(renderer.domElement, app.firstChild);
dprEl.textContent = String(renderer.getPixelRatio());

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0d12);
scene.environment = makeCeilingEnv(renderer);

const VIEW_SCALE = 1.08;
const aspect = window.innerWidth / Math.max(1, window.innerHeight);
const viewH = TABLE_H * VIEW_SCALE;
const viewW = viewH * aspect;
const camera = new THREE.OrthographicCamera(
  -viewW / 2, viewW / 2, viewH / 2, -viewH / 2, 1, 2000
);
camera.position.set(TABLE_W / 2, 420, TABLE_H / 2);
camera.up.set(0, 0, -1);
camera.lookAt(TABLE_W / 2, 0, TABLE_H / 2);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(TABLE_W / 2, 0, TABLE_H / 2);
controls.enableRotate = false;
controls.enablePan = true;
controls.screenSpacePanning = true;
controls.minZoom = 0.35;
controls.maxZoom = 5;
controls.update();

scene.add(new THREE.AmbientLight(0xdde4f2, 0.22));
scene.add(new THREE.HemisphereLight(0xf7f9ff, 0x123024, 0.62));

const key = new THREE.DirectionalLight(0xfff2dc, 2.05);
key.position.set(TABLE_W * 0.32, 250, TABLE_H * 0.18);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -280;
key.shadow.camera.right = 280;
key.shadow.camera.top = 190;
key.shadow.camera.bottom = -190;
key.shadow.camera.near = 30;
key.shadow.camera.far = 600;
key.shadow.bias = -0.00012;
key.shadow.normalBias = 0.4;
key.shadow.radius = 1.8;
scene.add(key);

const fill = new THREE.DirectionalLight(0x9eb0ff, 0.4);
fill.position.set(TABLE_W * 0.92, 110, TABLE_H * 0.88);
scene.add(fill);

const lamp = new THREE.SpotLight(0xfff8ec, 90, 750, Math.PI / 5.5, 0.4, 1.05);
lamp.position.set(TABLE_W / 2 + 20, 240, TABLE_H / 2 - 10);
lamp.target.position.set(TABLE_W / 2, 0, TABLE_H / 2);
scene.add(lamp);
scene.add(lamp.target);

buildTable(scene, renderer, { TABLE_W, TABLE_H });

/** All bodies including cue (for presentation). */
const balls = [];
/** Object balls only — what simulateFrame expects. */
const objectBalls = [];
/** @type {Map<any, object>} */
const byId = new Map();

function ballKind(n) {
  if (n >= 1 && n <= 7) return 'solid';
  if (n === 8) return 'solid';
  return 'stripe';
}

function resetPhysFields(body) {
  body.vx = 0;
  body.vy = 0;
  body.isMoving = false;
  body.visible = true;
  body.pocketed = false;
  body.pocketedPocket = null;
  body.spinX = 0;
  body.spinY = 0;
  body.spinFollow = 0;
  body.spinSide = 0;
  body.rotation = 0;
  body.rotationSpeed = 0;
  body.spinRate = 0;
  body.spinAxis.set(0, 0, 0);
  body._px = body.x;
  body._py = body.y;
  body.group.visible = true;
}

function addBall(spec, x, y) {
  const built = createBall(spec, BALL_R, renderer);
  scene.add(built.group);
  const quat = built.mesh.quaternion.clone();
  const body = {
    id: spec.id,
    number: spec.number ?? null,
    mesh: built.mesh,
    group: built.group,
    updatePresentation: built.updatePresentation,
    x,
    y,
    homeX: x,
    homeY: y,
    vx: 0,
    vy: 0,
    visible: true,
    pocketed: false,
    isMoving: false,
    spinX: 0,
    spinY: 0,
    spinFollow: 0,
    spinSide: 0,
    rotation: 0,
    rotationSpeed: 0,
    spinAxis: new THREE.Vector3(),
    spinRate: 0,
    quat
  };
  body.updatePresentation(x, y, quat);
  balls.push(body);
  byId.set(spec.id, body);
  if (spec.id !== 'cue') objectBalls.push(body);
  return body;
}

const cue = addBall({ id: 'cue', kind: 'cue' }, KITCHEN_RIGHT - 20, TABLE_H / 2);

for (let n = 1; n <= 15; n += 1) {
  const color = BALL_COLORS[n];
  addBall({
    id: n,
    kind: ballKind(n),
    number: n,
    base: color,
    stripe: color
  }, 400, 150);
}

let mode = 'idle';
let shotActive = false;
/** Aim direction (table radians, 0 = +X). */
let aimAngle = 0;
modeEl.textContent = mode;

function aimAtFootSpot() {
  aimAngle = Math.atan2(FOOT_SPOT_Y - cue.y, FOOT_SPOT_X - cue.x);
}

const _dq = new THREE.Quaternion();
const _axis = new THREE.Vector3();

function resetQuat(b) {
  b.quat.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0));
  b._px = b.x;
  b._py = b.y;
}

/**
 * Pure rolling: rotate by distance/radius about world axis ⊥ to travel.
 * Uses actual table displacement (not dt×velocity) so roll matches motion at any FPS.
 */
function syncPresentation(dt) {
  for (const b of balls) {
    if (!b.visible) {
      b.group.visible = false;
      continue;
    }
    b.group.visible = true;

    if (b._px == null) {
      b._px = b.x;
      b._py = b.y;
    }
    const dx = b.x - b._px;
    const dy = b.y - b._py;
    b._px = b.x;
    b._py = b.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 0.0005) {
      // World XZ travel (table x → world x, table y → world z).
      // Roll axis = travel × table-up = (-dy, 0, dx)
      _axis.set(-dy, 0, dx).normalize();
      _dq.setFromAxisAngle(_axis, dist / BALL_R);
      b.quat.premultiply(_dq);

      // Follow / draw english: small extra tumble about the same axis
      const follow = b.spinFollow || 0;
      if (Math.abs(follow) > 0.02) {
        _dq.setFromAxisAngle(_axis, follow * dist / BALL_R * 0.35);
        b.quat.premultiply(_dq);
      }
      // Side english: yaw about world up (swerve look)
      const side = b.spinSide || 0;
      if (Math.abs(side) > 0.02) {
        _axis.set(0, 1, 0);
        _dq.setFromAxisAngle(_axis, side * dist / BALL_R * 0.25);
        b.quat.premultiply(_dq);
      }
    }

    // Spin showcase only — in-place tumble, not used during shots
    if (mode === 'spin showcase' && Math.abs(b.spinRate) > 0.05 && b.spinAxis.lengthSq() > 0) {
      _dq.setFromAxisAngle(b.spinAxis, b.spinRate * dt);
      b.quat.premultiply(_dq);
      b.spinRate *= Math.pow(0.9985, dt * 60);
    }

    b.updatePresentation(b.x, b.y, b.quat);
  }
}

function stopAll() {
  shotActive = false;
  for (const b of balls) {
    b.vx = 0;
    b.vy = 0;
    b.isMoving = false;
    b.spinRate = 0;
    b.spinAxis.set(0, 0, 0);
    b.spinX = 0;
    b.spinY = 0;
    b.spinFollow = 0;
    b.spinSide = 0;
    b._px = b.x;
    b._py = b.y;
  }
}

function layoutRack() {
  stopAll();
  const racked = createEightBallRack(() => Math.random());
  for (const rb of racked) {
    const b = byId.get(rb.id);
    if (!b) continue;
    resetPhysFields(b);
    b.x = rb.x;
    b.y = rb.y;
    b.homeX = rb.x;
    b.homeY = rb.y;
    resetQuat(b);
    const yaw = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      (rb.id * 0.37) % (Math.PI * 2)
    );
    b.quat.premultiply(yaw);
    b.updatePresentation(b.x, b.y, b.quat);
  }
  resetPhysFields(cue);
  cue.x = KITCHEN_RIGHT - 25;
  cue.y = TABLE_H / 2;
  cue.homeX = cue.x;
  cue.homeY = cue.y;
  resetQuat(cue);
  cue.updatePresentation(cue.x, cue.y, cue.quat);
  aimAtFootSpot();
  mode = 'rack';
  modeEl.textContent = mode;
}

function layoutLineup() {
  stopAll();
  const places = inspectionLineup(340, 150, BALL_R);
  resetPhysFields(cue);
  cue.x = 120;
  cue.y = 150;
  resetQuat(cue);
  cue.updatePresentation(cue.x, cue.y, cue.quat);
  for (const p of places) {
    const b = byId.get(p.n);
    if (!b) continue;
    resetPhysFields(b);
    b.x = p.x;
    b.y = p.y;
    resetQuat(b);
    b.updatePresentation(b.x, b.y, b.quat);
  }
  aimAngle = 0;
  mode = 'lineup';
  modeEl.textContent = mode;
}

/** Keep current triangle if already racked; otherwise build a new one. */
function prepareBreakRack() {
  if (mode === 'rack') {
    // Same rack the player just set — only reset cue to kitchen / clear motion
    stopAll();
    for (const b of objectBalls) {
      resetPhysFields(b);
      b.x = b.homeX;
      b.y = b.homeY;
      b.updatePresentation(b.x, b.y, b.quat);
    }
    resetPhysFields(cue);
    cue.x = KITCHEN_RIGHT - 25;
    cue.y = TABLE_H / 2;
    cue.homeX = cue.x;
    cue.homeY = cue.y;
    resetQuat(cue);
    cue.updatePresentation(cue.x, cue.y, cue.quat);
    aimAtFootSpot();
    return;
  }
  layoutRack();
}

function fireShot(power, angleRad, englishAmt, englishDeg, label) {
  prepareBreakRack();
  aimAngle = angleRad;
  const speed = Math.max(0.05, Math.min(1, power)) * MAX_SHOT_SPEED;
  const vx = Math.cos(angleRad) * speed;
  const vy = Math.sin(angleRad) * speed;
  const eng = englishFromControl(englishAmt || 0, englishDeg || 0);
  applyStrike(cue, {
    vx,
    vy,
    spinFollow: eng.follow,
    spinSide: eng.side
  });
  shotActive = true;
  mode = label;
  modeEl.textContent = mode;
}

function spinShowcase() {
  layoutLineup();
  shotActive = false;
  for (const b of balls) {
    b.vx = 0;
    b.vy = 0;
    b.isMoving = false;
    b.spinAxis.set(0, 0, 1);
    if (b.id === 'cue') b.spinRate = 3.2;
    else if (b.number != null) b.spinRate = 2.3 + (b.number % 5) * 0.28;
  }
  mode = 'spin showcase';
  modeEl.textContent = mode;
}

document.getElementById('btnReset').onclick = () => layoutRack();
document.getElementById('btnLineup').onclick = () => layoutLineup();
document.getElementById('btnRoll').onclick = () => {
  fireShot(0.55, 0, 0, 0, 'forward roll');
};
document.getElementById('btnDraw').onclick = () => {
  // English control: down = draw (270°)
  fireShot(0.6, 0, 0.85, 270, 'draw / backspin');
};
document.getElementById('btnSide').onclick = () => {
  fireShot(0.55, 0.08, 0.7, 0, 'side spin');
};
document.getElementById('btnBreak').onclick = () => {
  fireShot(0.92, 0.012, 0.15, 0, 'break');
};
document.getElementById('btnSpin').onclick = () => spinShowcase();

let last = performance.now();
let frames = 0;
let fpsAccum = 0;
let fpsLast = performance.now();

function frame(now) {
  let dt = (now - last) / 1000;
  if (dt > 0.05) dt = 0.05;
  if (dt < 0) dt = 0;
  last = now;
  const t0 = performance.now();

  if (shotActive) {
    const result = simulateFrame(cue, objectBalls);
    if (result.allStopped) {
      shotActive = false;
      aimAtFootSpot();
    }
  }

  syncPresentation(dt || 1 / 60);
  controls.update();
  renderer.render(scene, camera);

  const frameMs = performance.now() - t0;
  frames += 1;
  fpsAccum += frameMs;
  if (now - fpsLast >= 500) {
    fpsEl.textContent = ((frames * 1000) / (now - fpsLast)).toFixed(0);
    msEl.textContent = (fpsAccum / frames).toFixed(2);
    frames = 0;
    fpsAccum = 0;
    fpsLast = now;
  }
  requestAnimationFrame(frame);
}

function onResize() {
  const w = window.innerWidth;
  const h = Math.max(1, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
  dprEl.textContent = String(renderer.getPixelRatio());
  const a = w / h;
  const vh = TABLE_H * VIEW_SCALE;
  const vw = vh * a;
  camera.left = -vw / 2;
  camera.right = vw / 2;
  camera.top = vh / 2;
  camera.bottom = -vh / 2;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);

window.__G0 = { scene, camera, renderer, balls, objectBalls, byId, cue, THREE, GAME_EIGHT };

layoutRack();
requestAnimationFrame(frame);

console.info('[play-pool-g0] Using shipping poolPhysics.simulateFrame');
