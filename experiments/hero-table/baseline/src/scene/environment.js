import * as THREE from 'three';
import { DIMENSIONS, inch } from '../spec/dimensions.js';
import { FLOOR_Y } from '../geometry/cabinet.js';

export function createRoom(materials) {
  const group = new THREE.Group();
  group.name = 'room';

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 12), materials.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  floor.receiveShadow = true;
  floor.name = 'floor';
  group.add(floor);

  const wallHeight = 3.4;
  const wallMaterial = materials.wall;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(14, wallHeight), wallMaterial);
  back.position.set(0, FLOOR_Y + wallHeight / 2, -5.2);
  back.receiveShadow = true;
  back.name = 'wall-back';
  group.add(back);

  const left = new THREE.Mesh(new THREE.PlaneGeometry(12, wallHeight), wallMaterial);
  left.rotation.y = Math.PI / 2;
  left.position.set(-6.5, FLOOR_Y + wallHeight / 2, 0);
  left.name = 'wall-left';
  group.add(left);

  const right = left.clone();
  right.rotation.y = -Math.PI / 2;
  right.position.x = 6.5;
  right.name = 'wall-right';
  group.add(right);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 12),
    new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.95 })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = FLOOR_Y + wallHeight;
  ceiling.name = 'ceiling';
  group.add(ceiling);

  // Baseboard.
  const baseboard = new THREE.Mesh(
    new THREE.BoxGeometry(14, inch(4), inch(0.6)),
    new THREE.MeshStandardMaterial({ color: 0x151617, roughness: 0.6 })
  );
  baseboard.position.set(0, FLOOR_Y + inch(2), -5.18);
  group.add(baseboard);

  return group;
}

export function createFixture(materials) {
  const group = new THREE.Group();
  group.name = 'overhead-fixture';
  const length = DIMENSIONS.fixture.length;
  const width = DIMENSIONS.fixture.width;
  const y = DIMENSIONS.fixture.undersideAboveCloth;

  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(length + inch(2), inch(3.2), width + inch(2)),
    materials.fixtureHousing
  );
  housing.position.y = y + inch(1.7);
  housing.name = 'fixture-housing';
  group.add(housing);

  // Beveled lower rim.
  const rim = new THREE.Mesh(
    new THREE.BoxGeometry(length + inch(2.4), inch(0.45), width + inch(2.4)),
    materials.fixtureHousing
  );
  rim.position.y = y + inch(0.25);
  rim.name = 'fixture-rim';
  group.add(rim);

  const panelCount = 3;
  const gap = inch(0.6);
  const panelLength = (length - gap * (panelCount - 1)) / panelCount;
  const visible = new THREE.Group();
  visible.name = 'fixture-visible';
  for (let i = 0; i < panelCount; i += 1) {
    const diffuser = new THREE.Mesh(
      new THREE.BoxGeometry(panelLength, inch(0.12), width),
      materials.fixtureDiffuser
    );
    diffuser.position.set(-length / 2 + panelLength / 2 + i * (panelLength + gap), y + inch(0.04), 0);
    diffuser.name = 'fixture-diffuser';
    visible.add(diffuser);
  }
  group.add(visible);
  visible.add(housing);
  visible.add(rim);

  // Suspension rods to ceiling.
  const ceilingY = FLOOR_Y + 3.4;
  for (const x of [-length * 0.35, length * 0.35]) {
    const rodHeight = ceilingY - (y + inch(3.3));
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(inch(0.12), inch(0.12), rodHeight, 12),
      materials.metal
    );
    rod.position.set(x, y + inch(3.3) + rodHeight / 2, 0);
    rod.name = 'fixture-rod';
    visible.add(rod);
  }

  return { group, visible, undersideY: y };
}
