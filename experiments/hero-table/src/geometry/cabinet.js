import * as THREE from 'three';
import { DIMENSIONS, inch } from '../spec/dimensions.js';
import { RAIL_OUTER } from './rails.js';
import { extrudePolygon, roundedRect } from './meshBuilder.js';

const FLOOR_Y = -DIMENSIONS.playingSurface.height;

export function buildCabinet() {
  const group = new THREE.Group();
  group.name = 'cabinet';

  const apronTop = -inch(1.55);
  const apronBottom = apronTop - DIMENSIONS.cabinet.apronHeight;
  const inset = inch(0.35);
  const halfX = RAIL_OUTER.x - inset;
  const halfZ = RAIL_OUTER.z - inset;

  const apron = new THREE.Mesh(
    extrudePolygon(roundedRect(halfX, halfZ, inch(0.45), 6), apronTop, apronBottom, { uvScale: 1 })
  );
  apron.name = 'apron';
  group.add(apron);

  // Hardwood accent band below the apron.
  const band = new THREE.Mesh(
    extrudePolygon(roundedRect(halfX + inch(0.06), halfZ + inch(0.06), inch(0.45), 6), apronBottom + inch(0.05), apronBottom - inch(0.7), { uvScale: 1 })
  );
  band.name = 'apron-accent';
  group.add(band);

  // Panel divisions: shallow inset strips on long sides.
  const panelDepth = inch(0.08);
  for (const sz of [-1, 1]) {
    for (const x of [-halfX * 0.5, 0, halfX * 0.5]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(inch(0.08), DIMENSIONS.cabinet.apronHeight - inch(1.2), panelDepth));
      seam.position.set(x, (apronTop + apronBottom) / 2, sz * (halfZ + panelDepth * 0.2));
      seam.name = 'apron-seam';
      group.add(seam);
    }
  }

  // Understructure beam visible from standing height.
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(halfX * 1.7, inch(3), inch(4))
  );
  beam.position.set(0, apronBottom - inch(2.2), 0);
  beam.name = 'support-beam';
  group.add(beam);

  const legInset = DIMENSIONS.cabinet.legInset;
  const legTop = apronBottom - inch(0.4);
  const legPositions = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      legPositions.push([sx * (halfX - legInset), sz * (halfZ - legInset)]);
    }
  }
  // Center legs on long sides.
  for (const sz of [-1, 1]) legPositions.push([0, sz * (halfZ - legInset)]);

  const legs = [];
  for (const [x, z] of legPositions) {
    const leg = createLeg(legTop, FLOOR_Y + inch(0.55));
    leg.position.set(x, 0, z);
    group.add(leg);
    legs.push(leg);

    const foot = new THREE.Mesh(new THREE.CylinderGeometry(inch(0.75), inch(0.95), inch(0.55), 24));
    foot.position.set(x, FLOOR_Y + inch(0.275), z);
    foot.name = 'leveling-foot';
    group.add(foot);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(inch(0.22), inch(0.22), inch(0.5), 12));
    stem.position.set(x, FLOOR_Y + inch(0.7), z);
    stem.name = 'leveling-stem';
    group.add(stem);
  }

  return { group, apronBottom, floorY: FLOOR_Y };
}

function createLeg(top, bottom) {
  const height = top - bottom;
  const topRadius = inch(2.15);
  const points = [];
  const profile = [
    [topRadius * 1.08, 0],
    [topRadius * 1.08, 0.08],
    [topRadius, 0.14],
    [topRadius * 0.92, 0.35],
    [topRadius * 0.78, 0.7],
    [topRadius * 0.72, 0.9],
    [topRadius * 0.82, 0.96],
    [topRadius * 0.82, 1]
  ];
  for (const [r, t] of profile) points.push(new THREE.Vector2(r, t * height));
  const geometry = new THREE.LatheGeometry(points, 32);
  const mesh = new THREE.Mesh(geometry);
  mesh.position.y = bottom;
  mesh.name = 'leg';

  // Square collar at top for attachment detail.
  const collar = new THREE.Mesh(new THREE.BoxGeometry(inch(4.8), inch(1.1), inch(4.8)));
  collar.position.y = top - inch(0.55);
  collar.name = 'leg-collar';

  const leg = new THREE.Group();
  leg.name = 'leg-assembly';
  leg.add(mesh);
  leg.add(collar);
  return leg;
}

export { FLOOR_Y };
