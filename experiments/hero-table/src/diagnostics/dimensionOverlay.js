import * as THREE from 'three';
import { DIMENSIONS, inch } from '../spec/dimensions.js';
import { createPocketLayout, PLAYING_HALF } from '../geometry/pocketLayout.js';
import { sightPositions } from '../geometry/rails.js';

function line(points, color) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  return new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 }));
}

export function createDimensionOverlay() {
  const group = new THREE.Group();
  group.name = 'dimension-overlay';
  group.visible = false;
  group.renderOrder = 10;
  const y = 0.004;
  const hx = PLAYING_HALF.x;
  const hz = PLAYING_HALF.z;

  group.add(line([
    new THREE.Vector3(-hx, y, -hz),
    new THREE.Vector3(hx, y, -hz),
    new THREE.Vector3(hx, y, hz),
    new THREE.Vector3(-hx, y, hz),
    new THREE.Vector3(-hx, y, -hz)
  ], 0xffd34d));

  for (const pocket of createPocketLayout()) {
    const [a, b] = pocket.tips;
    group.add(line([
      new THREE.Vector3(a.x, y + 0.01, a.z),
      new THREE.Vector3(b.x, y + 0.01, b.z)
    ], 0x55e0ff));
    group.add(line([
      new THREE.Vector3(pocket.mouthMid.x, y + 0.01, pocket.mouthMid.z),
      new THREE.Vector3(pocket.slatePoint.x, y + 0.01, pocket.slatePoint.z)
    ], 0xff6b6b));
    pocket.tips.forEach((tip, index) => {
      const dir = pocket.facings[index];
      group.add(line([
        new THREE.Vector3(tip.x, DIMENSIONS.cushion.noseHeight, tip.z),
        new THREE.Vector3(tip.x + dir.x * inch(2), DIMENSIONS.cushion.noseHeight, tip.z + dir.z * inch(2))
      ], 0x9dff8a));
    });
  }

  for (const sight of sightPositions()) {
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(inch(0.18), inch(0.26), 20),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthTest: false })
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(sight.x, DIMENSIONS.rail.capHeightAboveCloth + 0.003, sight.z);
    group.add(marker);
  }

  // Table height reference from floor to cloth.
  group.add(line([
    new THREE.Vector3(hx + DIMENSIONS.rail.widthIncludingCushion + 0.08, -DIMENSIONS.playingSurface.height, hz),
    new THREE.Vector3(hx + DIMENSIONS.rail.widthIncludingCushion + 0.08, 0, hz)
  ], 0xffffff));

  group.traverse((object) => {
    object.renderOrder = 10;
  });
  return group;
}
