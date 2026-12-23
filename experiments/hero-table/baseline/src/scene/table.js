import * as THREE from 'three';
import { buildBedGeometry, buildSlateBevelGeometry, buildPocketLinerGeometry } from '../geometry/bed.js';
import { buildCushionGeometry, buildFacingGeometry } from '../geometry/cushions.js';
import {
  buildRailEdgeGeometry,
  buildSightGeometry,
  sightPositions
} from '../geometry/rails.js';
import { buildRailFrameGeometry } from '../geometry/railFrame.js';
import { buildPocketBackGeometry } from '../geometry/pocketBacks.js';
import { buildCabinet } from '../geometry/cabinet.js';

function prepare(mesh, { cast = true, receive = true } = {}) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

export function createTable(materials) {
  const table = new THREE.Group();
  table.name = 'hero-table';

  const bed = prepare(new THREE.Mesh(buildBedGeometry(), materials.cloth));
  bed.name = 'playing-bed';
  table.add(bed);

  const bevel = prepare(new THREE.Mesh(buildSlateBevelGeometry(), materials.cloth), { cast: false });
  bevel.name = 'slate-bevels';
  bevel.material.side = THREE.DoubleSide;
  table.add(bevel);

  const liners = buildPocketLinerGeometry();
  liners.traverse((object) => {
    if (object.isMesh) {
      object.material = materials.liner;
      prepare(object);
    }
  });
  table.add(liners);

  const cushions = prepare(new THREE.Mesh(buildCushionGeometry(), materials.cushionCloth));
  cushions.name = 'cushions';
  cushions.material.side = THREE.DoubleSide;
  table.add(cushions);

  const facings = prepare(new THREE.Mesh(buildFacingGeometry(), materials.facing));
  facings.name = 'pocket-facings';
  table.add(facings);

  const railFrame = prepare(new THREE.Mesh(buildRailFrameGeometry(), materials.wood));
  railFrame.name = 'rail-frame';
  table.add(railFrame);

  const pocketBacks = prepare(new THREE.Mesh(buildPocketBackGeometry(), materials.liner));
  pocketBacks.name = 'pocket-backs';
  pocketBacks.material.side = THREE.DoubleSide;
  table.add(pocketBacks);

  const edges = prepare(new THREE.Mesh(buildRailEdgeGeometry(), materials.wood), { cast: false });
  edges.name = 'rail-edge-bevels';
  edges.material.side = THREE.DoubleSide;
  table.add(edges);

  const sightGeometry = buildSightGeometry();
  const sights = sightPositions();
  sights.forEach((sight, index) => {
    const mesh = prepare(new THREE.Mesh(sightGeometry, materials.sight), { cast: false });
    mesh.position.set(sight.x, 0.04445 + 0.0004, sight.z);
    mesh.rotation.y = sight.rotation + Math.PI / 2;
    mesh.name = `sight-${index + 1}`;
    table.add(mesh);
  });

  const cabinet = buildCabinet();
  cabinet.group.traverse((object) => {
    if (!object.isMesh) return;
    prepare(object);
    if (object.name === 'apron-accent') object.material = materials.wood;
    else if (object.name === 'leveling-foot' || object.name === 'leveling-stem') object.material = materials.metal;
    else if (object.name === 'apron-seam') object.material = materials.metal;
    else if (object.name === 'leg' || object.name === 'leg-collar') object.material = materials.wood;
    else object.material = materials.cabinet;
  });
  table.add(cabinet.group);

  table.userData.sightCount = sights.length;
  return table;
}
