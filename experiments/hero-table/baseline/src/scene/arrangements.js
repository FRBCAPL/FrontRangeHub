import * as THREE from 'three';
import { DIMENSIONS, inch } from '../spec/dimensions.js';
import { PLAYING_HALF } from '../geometry/pocketLayout.js';

const R = DIMENSIONS.ball.radius;
const D = DIMENSIONS.ball.diameter;

function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function orientation(random) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(
    random() * Math.PI * 2,
    random() * Math.PI * 2,
    random() * Math.PI * 2,
    'XYZ'
  ));
  return q;
}

function ball(id, x, z, random, quaternion = null) {
  return { id, x, z, quaternion: quaternion || orientation(random) };
}

function rack() {
  const random = seeded(11);
  const balls = [];
  const apexX = PLAYING_HALF.x / 2;
  const rowGap = D * Math.sqrt(3) / 2;
  const order = [
    [1],
    [9, 2],
    [10, 8, 3],
    [11, 4, 12, 5],
    [6, 13, 7, 14, 15]
  ];
  order.forEach((row, rowIndex) => {
    row.forEach((id, index) => {
      const x = apexX + rowIndex * rowGap;
      const z = (index - (row.length - 1) / 2) * D;
      // Presentation: keep several numbers readable from overhead.
      const q = rowIndex < 2
        ? new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2))
        : orientation(random);
      balls.push(ball(id, x, z, random, q));
    });
  });
  balls.push(ball('cue', -PLAYING_HALF.x / 2, 0, random));
  return {
    id: 'rack',
    name: '1 · Tournament rack',
    balls,
    cue: {
      tip: new THREE.Vector3(-PLAYING_HALF.x / 2 - R - inch(0.35), R, 0),
      direction: new THREE.Vector3(1, 0, 0),
      elevation: THREE.MathUtils.degToRad(1.5)
    },
    camera: 'overhead-perspective'
  };
}

function heroShot() {
  const random = seeded(21);
  const cue = { x: -0.55, z: -0.18 };
  const target = { x: 0.35, z: 0.12 };
  const position = { x: 0.78, z: -0.36 };
  const direction = new THREE.Vector3(target.x - cue.x, 0, target.z - cue.z).normalize();
  // Aim slightly off center for a cut.
  direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(-4));
  return {
    id: 'hero',
    name: '2 · Hero cut shot',
    balls: [
      ball('cue', cue.x, cue.z, random),
      ball('3', target.x, target.z, random),
      ball('6', position.x, position.z, random),
      ball('8', -0.1, 0.42, random),
      ball('12', 0.95, 0.4, random)
    ],
    cue: {
      tip: new THREE.Vector3(cue.x - direction.x * (R + inch(0.25)), R * 1.02, cue.z - direction.z * (R + inch(0.25))),
      direction,
      elevation: THREE.MathUtils.degToRad(2)
    },
    camera: 'shooting',
    aim: { cue, direction }
  };
}

function pocketInspection() {
  const random = seeded(31);
  const cornerX = PLAYING_HALF.x;
  const cornerZ = PLAYING_HALF.z;
  return {
    id: 'pockets',
    name: '3 · Pocket and cushion inspection',
    balls: [
      // On the corner shelf, beyond the mouth.
      ball('5', cornerX - inch(1.15), cornerZ - inch(1.15), random),
      ball('2', inch(0.4), cornerZ - inch(0.55), random),
      ball('14', -0.72, -cornerZ + R + inch(0.01), random),
      ball('9', 0.2, 0.05, random),
      ball('cue', -0.9, 0.25, random)
    ],
    cue: null,
    camera: 'pocket'
  };
}

function scattered() {
  const random = seeded(41);
  const spots = [
    ['cue', -0.82, -0.31],
    [1, -0.35, 0.22],
    [2, 0.12, -0.44],
    [3, 0.48, 0.31],
    [4, 0.91, -0.12],
    [5, -1.05, 0.38],
    [6, -0.12, 0.05],
    [7, 0.66, -0.48],
    [8, 0.22, 0.5],
    [9, -0.58, -0.52],
    [10, 1.08, 0.36],
    [11, -0.2, -0.18],
    [12, 0.38, 0.02],
    [13, -1.12, -0.08],
    [14, 0.98, -0.52],
    [15, -0.7, 0.48]
  ];
  return {
    id: 'scattered',
    name: '4 · Scattered table',
    balls: spots.map(([id, x, z]) => ball(id, x, z, random)),
    cue: null,
    camera: 'standing'
  };
}

function showcase() {
  const random = seeded(51);
  return {
    id: 'showcase',
    name: '5 · Equipment showcase',
    balls: [
      ball('cue', 0.72, 0.36, random, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 0.3, 0.2))),
      ball('1', 0.86, 0.25, random, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.4, Math.PI / 2))),
      ball('8', 0.98, 0.39, random, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, -0.5, Math.PI / 2))),
      ball('11', 0.83, 0.5, random),
      ball('4', -0.4, -0.2, random)
    ],
    cue: {
      // Rest the cue along the near long rail, on top of the rail cap.
      tip: new THREE.Vector3(0.15, DIMENSIONS.rail.capHeightAboveCloth + inch(0.32), PLAYING_HALF.z + inch(4.1)),
      direction: new THREE.Vector3(1, 0, 0.04).normalize(),
      elevation: 0,
      resting: true
    },
    camera: 'showcase'
  };
}

export function createArrangements() {
  return [rack(), heroShot(), pocketInspection(), scattered(), showcase()];
}
