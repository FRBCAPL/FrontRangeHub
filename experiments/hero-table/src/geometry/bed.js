import * as THREE from 'three';
import { DIMENSIONS, inch } from '../spec/dimensions.js';
import { createPocketLayout, PLAYING_HALF, facingEnd } from './pocketLayout.js';
import { extrudePolygon, MeshBuilder } from './meshBuilder.js';

const SLATE = DIMENSIONS.pockets.slateThickness;

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Slate opening curve behind a pocket, passing through the shelf reference point. */
export function slateOpening(pocket, segments = 18) {
  const [tipA, tipB] = pocket.tips;
  const endA = facingEnd(tipA, pocket.facings[0], inch(2.0));
  const endB = facingEnd(tipB, pocket.facings[1], inch(2.0));
  const points = [];

  // Curve from the end of one facing, around the back through the slate point, to the other.
  const back = {
    x: pocket.slatePoint.x + pocket.outward.x * inch(pocket.type === 'corner' ? 1.15 : 1.35),
    z: pocket.slatePoint.z + pocket.outward.z * inch(pocket.type === 'corner' ? 1.15 : 1.35)
  };

  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    // Quadratic curves joined at the back point, constrained near slate reference.
    const control = i <= segments / 2 ? pocket.slatePoint : pocket.slatePoint;
    const from = i <= segments / 2 ? endA : back;
    const to = i <= segments / 2 ? back : endB;
    const local = i <= segments / 2 ? t * 2 : (t - 0.5) * 2;
    const mt = 1 - local;
    const x = mt * mt * from.x + 2 * mt * local * control.x + local * local * to.x;
    const z = mt * mt * from.z + 2 * mt * local * control.z + local * local * to.z;
    points.push([x, z]);
  }
  return { points, endA, endB, back };
}

/**
 * Outline of the cloth-covered bed.
 * Follows cushion nose lines and enters each pocket along the facings to the slate opening.
 */
export function bedOutline() {
  const pockets = createPocketLayout();
  const byId = Object.fromEntries(pockets.map((p) => [p.id, p]));
  const outline = [];

  const appendPocket = (pocket, firstTipIndex) => {
    const opening = slateOpening(pocket);
    const firstTip = pocket.tips[firstTipIndex];
    const secondTip = pocket.tips[1 - firstTipIndex];
    const firstEnd = firstTipIndex === 0 ? opening.endA : opening.endB;
    const secondEnd = firstTipIndex === 0 ? opening.endB : opening.endA;
    outline.push([firstTip.x, firstTip.z]);
    outline.push([firstEnd.x, firstEnd.z]);
    const curve = firstTipIndex === 0 ? opening.points : [...opening.points].reverse();
    for (const p of curve) outline.push(p);
    outline.push([secondEnd.x, secondEnd.z]);
    outline.push([secondTip.x, secondTip.z]);
  };

  // Walk clockwise viewed from above: start at head-south corner, along south long rail toward foot.
  appendPocket(byId['corner-head-south'], 1);
  appendPocket(byId['side-south'], 0);
  appendPocket(byId['corner-foot-south'], 0);
  appendPocket(byId['corner-foot-north'], 1);
  appendPocket(byId['side-north'], 1);
  appendPocket(byId['corner-head-north'], 0);

  return outline;
}

export function buildBedGeometry() {
  const outline = bedOutline();
  // Cloth top is y = 0. Slate extends below.
  return extrudePolygon(outline, 0, -SLATE, { uvScale: 1.6 });
}

/** Bevel around slate openings, visible at pocket edges. */
export function buildSlateBevelGeometry() {
  const pockets = createPocketLayout();
  const builder = new MeshBuilder();
  const bevel = DIMENSIONS.pockets.slateBevel;

  for (const pocket of pockets) {
    const opening = slateOpening(pocket);
    const pts = opening.points;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz) || 1;
      let nx = -dz / len;
      let nz = dx / len;
      const midX = (a[0] + b[0]) / 2;
      const midZ = (a[1] + b[1]) / 2;
      if (nx * (pocket.mouthMid.x - midX) + nz * (pocket.mouthMid.z - midZ) < 0) {
        nx = -nx;
        nz = -nz;
      }
      const topA = [a[0], 0, a[1]];
      const topB = [b[0], 0, b[1]];
      const lowA = [a[0] - nx * bevel, -bevel, a[1] - nz * bevel];
      const lowB = [b[0] - nx * bevel, -bevel, b[1] - nz * bevel];
      const n = [nx * 0.7, 0.7, nz * 0.7];
      builder.quad(topA, topB, lowB, lowA, n, n, n, n, [0, 0], [1, 0], [1, 1], [0, 1]);

      const wallA = [lowA[0], -SLATE, lowA[2]];
      const wallB = [lowB[0], -SLATE, lowB[2]];
      const wn = [nx, 0, nz];
      builder.quad(lowA, lowB, wallB, wallA, wn, wn, wn, wn, [0, 0], [1, 0], [1, 1], [0, 1]);
    }
  }
  const geometry = builder.build();
  geometry.computeVertexNormals();
  return geometry;
}

/** Recessed pocket liners below the openings. */
export function buildPocketLinerGeometry() {
  const pockets = createPocketLayout();
  const group = new THREE.Group();
  group.name = 'pocket-liners';

  for (const pocket of pockets) {
    const opening = slateOpening(pocket);
    const depth = inch(5.5);
    const pts = [
      [opening.endA.x, opening.endA.z],
      ...opening.points,
      [opening.endB.x, opening.endB.z]
    ];
    // Close across the mouth side slightly behind the shelf.
    const liner = extrudePolygon(pts, -SLATE, -SLATE - depth, { uvScale: 2 });
    const mesh = new THREE.Mesh(liner);
    mesh.name = `${pocket.id}-liner`;
    mesh.userData.pocket = pocket.id;
    group.add(mesh);

    // Bottom of liner.
    const bottom = new THREE.Mesh(extrudePolygon(pts, -SLATE - depth, -SLATE - depth - inch(0.15)));
    bottom.name = `${pocket.id}-liner-bottom`;
    group.add(bottom);
  }
  void distance;
  return group;
}

export function playingBounds() {
  return PLAYING_HALF;
}
