import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DIMENSIONS, inch } from '../spec/dimensions.js';
import { PLAYING_HALF } from '../geometry/pocketLayout.js';
import { FLOOR_Y } from '../geometry/cabinet.js';

export const CAMERA_MODES = [
  { id: 'overhead-ortho', label: 'Overhead orthographic' },
  { id: 'overhead-perspective', label: 'Overhead perspective' },
  { id: 'standing', label: 'Standing height' },
  { id: 'orbit', label: 'Orbit inspection' },
  { id: 'shooting', label: 'Behind the cue' },
  { id: 'pocket', label: 'Pocket close-up' },
  { id: 'showcase', label: 'Equipment close-up' }
];

export function createCameraRig(renderer, domElement) {
  const aspect = () => domElement.clientWidth / Math.max(1, domElement.clientHeight);
  const perspective = new THREE.PerspectiveCamera(40, aspect(), 0.01, 60);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 60);

  const controls = new OrbitControls(perspective, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 0.12;
  controls.maxDistance = 9;
  controls.maxPolarAngle = Math.PI * 0.495;

  const shooting = {
    eyeHeight: inch(9),
    distanceBehind: inch(16),
    lateralOffset: inch(0.4),
    fov: 48,
    pitchDeg: -8
  };

  const state = {
    mode: 'overhead-perspective',
    active: perspective,
    aim: null
  };

  function fitOrtho() {
    const a = aspect();
    const halfHeight = Math.max(DIMENSIONS.rail.overallWidth / 2, DIMENSIONS.rail.overallLength / 2 / a) * 1.08;
    const halfWidth = halfHeight * a;
    ortho.left = -halfWidth;
    ortho.right = halfWidth;
    ortho.top = halfHeight;
    ortho.bottom = -halfHeight;
    ortho.updateProjectionMatrix();
  }

  function applyMode(mode, aim = state.aim) {
    state.mode = mode;
    state.aim = aim;
    controls.enabled = mode === 'orbit' || mode === 'pocket' || mode === 'showcase' || mode === 'standing';

    if (mode === 'overhead-ortho') {
      state.active = ortho;
      fitOrtho();
      ortho.position.set(0, 4, 0);
      ortho.up.set(0, 0, -1);
      ortho.lookAt(0, 0, 0);
      controls.enabled = false;
      return;
    }

    state.active = perspective;
    perspective.aspect = aspect();
    perspective.up.set(0, 1, 0);
    perspective.near = 0.01;

    if (mode === 'overhead-perspective') {
      perspective.fov = 38;
      perspective.position.set(0, 3.15, 0.001);
      perspective.up.set(0, 0, -1);
      perspective.lookAt(0, 0, 0);
      controls.enabled = false;
    } else if (mode === 'standing') {
      perspective.fov = 50;
      // Adult standing eye height about 1.6 m above the floor, beside the long rail.
      perspective.position.set(0.35, FLOOR_Y + 1.62, PLAYING_HALF.z + 1.15);
      controls.target.set(0, 0, 0);
      perspective.lookAt(controls.target);
    } else if (mode === 'orbit') {
      perspective.fov = 42;
      perspective.position.set(1.9, 1.15, 1.65);
      controls.target.set(0, -0.15, 0);
      perspective.lookAt(controls.target);
    } else if (mode === 'shooting') {
      applyShooting();
      controls.enabled = false;
    } else if (mode === 'pocket') {
      perspective.fov = 40;
      perspective.position.set(PLAYING_HALF.x - 0.55, 0.22, PLAYING_HALF.z - 0.48);
      controls.target.set(PLAYING_HALF.x - 0.04, -0.02, PLAYING_HALF.z - 0.04);
      perspective.lookAt(controls.target);
    } else if (mode === 'showcase') {
      perspective.fov = 36;
      perspective.position.set(0.15, 0.48, 1.45);
      controls.target.set(0.65, 0.03, 0.55);
      perspective.lookAt(controls.target);
    }
    perspective.updateProjectionMatrix();
    controls.object = perspective;
    controls.update();
    constrain();
  }

  function applyShooting() {
    const aim = state.aim || {
      cue: { x: -0.55, z: -0.18 },
      direction: new THREE.Vector3(1, 0, 0.25).normalize()
    };
    const dir = aim.direction.clone().setY(0).normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    perspective.fov = shooting.fov;
    perspective.near = 0.015;
    perspective.position.set(
      aim.cue.x - dir.x * shooting.distanceBehind + side.x * shooting.lateralOffset,
      shooting.eyeHeight,
      aim.cue.z - dir.z * shooting.distanceBehind + side.z * shooting.lateralOffset
    );
    const lookDistance = 1.2;
    const pitch = THREE.MathUtils.degToRad(shooting.pitchDeg);
    const target = new THREE.Vector3(
      perspective.position.x + dir.x * lookDistance,
      perspective.position.y + Math.tan(pitch) * lookDistance,
      perspective.position.z + dir.z * lookDistance
    );
    perspective.up.set(0, 1, 0);
    perspective.lookAt(target);
    perspective.updateProjectionMatrix();
  }

  function constrain() {
    const camera = state.active;
    if (camera.position.y < FLOOR_Y + 0.05) camera.position.y = FLOOR_Y + 0.05;
    // Keep orbit camera above the cloth when it is over the playing surface.
    const overBed = Math.abs(camera.position.x) < PLAYING_HALF.x && Math.abs(camera.position.z) < PLAYING_HALF.z;
    if (overBed && camera.position.y < 0.04 && state.mode !== 'shooting') camera.position.y = 0.04;
  }

  controls.addEventListener('change', constrain);

  function resize() {
    perspective.aspect = aspect();
    perspective.updateProjectionMatrix();
    fitOrtho();
  }

  return {
    state,
    perspective,
    ortho,
    controls,
    shooting,
    applyMode,
    applyShooting,
    resize,
    reset() {
      applyMode(state.mode, state.aim);
    }
  };
}
