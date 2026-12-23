import * as THREE from 'three';
import { DIMENSIONS, inch } from '../spec/dimensions.js';
import { createPocketLayout, PLAYING_HALF } from './pocketLayout.js';
import { cushionRuns, cushionTopHeight } from './cushions.js';
import { extrudePolygon, roundedRect, MeshBuilder } from './meshBuilder.js';

const RAIL_W = DIMENSIONS.rail.widthIncludingCushion;
const CAP_TOP = DIMENSIONS.rail.capHeightAboveCloth;
const OUTER_X = PLAYING_HALF.x + RAIL_W;
const OUTER_Z = PLAYING_HALF.z + RAIL_W;

function railSectionPolygon(run) {
  const inner = DIMENSIONS.cushion.width - inch(0.05);
  const outer = RAIL_W;
  const start = run.start;
  const end = run.end;
  const o = run.outward;
  const p = (base, dist) => [base.x + o.x * dist, base.z + o.z * dist];

  // Extend rail sections slightly toward pocket castings.
  return [p(start, inner), p(end, inner), p(end, outer), p(start, outer)];
}

export function buildRailGeometry() {
  const runs = cushionRuns();
  const geometries = [];
  const bottom = -inch(1.6);
  for (const run of runs) {
    const polygon = railSectionPolygon(run);
    geometries.push({
      id: run.id,
      geometry: extrudePolygon(polygon, CAP_TOP, bottom, { uvScale: 1.2 })
    });
  }
  return geometries;
}

/** Rounded outer edge highlight: a thin bevel strip along outside top edges. */
export function buildRailEdgeGeometry() {
  const builder = new MeshBuilder();
  const radius = inch(0.18);
  const outer = [
    { axis: 'z', sign: 1, from: -OUTER_X, to: OUTER_X },
    { axis: 'z', sign: -1, from: -OUTER_X, to: OUTER_X },
    { axis: 'x', sign: 1, from: -OUTER_Z, to: OUTER_Z },
    { axis: 'x', sign: -1, from: -OUTER_Z, to: OUTER_Z }
  ];
  const steps = 6;
  for (const edge of outer) {
    const segments = 40;
    for (let s = 0; s < segments; s += 1) {
      for (let k = 0; k < steps; k += 1) {
        const a0 = (k / steps) * (Math.PI / 2);
        const a1 = ((k + 1) / steps) * (Math.PI / 2);
        const t0 = edge.from + ((edge.to - edge.from) * s) / segments;
        const t1 = edge.from + ((edge.to - edge.from) * (s + 1)) / segments;
        const point = (t, a) => {
          const inset = radius * (1 - Math.sin(a));
          const y = CAP_TOP - radius * (1 - Math.cos(a));
          if (edge.axis === 'z') {
            const zEdge = edge.sign * OUTER_Z - edge.sign * inset;
            return [t, y, zEdge];
          }
          const xEdge = edge.sign * OUTER_X - edge.sign * inset;
          return [xEdge, y, t];
        };
        const p00 = point(t0, a0);
        const p10 = point(t1, a0);
        const p11 = point(t1, a1);
        const p01 = point(t0, a1);
        const n = [0, 1, 0];
        builder.quad(p00, p10, p11, p01, n, n, n, n, [t0, a0], [t1, a0], [t1, a1], [t0, a1]);
      }
    }
  }
  const geometry = builder.build();
  geometry.computeVertexNormals();
  return geometry;
}

export function sightPositions() {
  const positions = [];
  const interval = DIMENSIONS.sights.interval;
  const setback = DIMENSIONS.sights.setbackFromNose;

  for (const sz of [-1, 1]) {
    for (let i = 1; i <= 7; i += 1) {
      if (i === 4) continue; // side pocket center
      const x = -PLAYING_HALF.x + i * interval;
      positions.push({
        x,
        z: sz * (PLAYING_HALF.z + setback),
        rotation: 0,
        rail: sz > 0 ? 'long-north' : 'long-south'
      });
    }
  }
  for (const sx of [-1, 1]) {
    for (let i = 1; i <= 3; i += 1) {
      const z = -PLAYING_HALF.z + i * interval;
      positions.push({
        x: sx * (PLAYING_HALF.x + setback),
        z,
        rotation: Math.PI / 2,
        rail: sx > 0 ? 'short-foot' : 'short-head'
      });
    }
  }
  return positions;
}

export function buildSightGeometry() {
  const shape = new THREE.Shape();
  const hl = DIMENSIONS.sights.length / 2;
  const hw = DIMENSIONS.sights.width / 2;
  shape.moveTo(0, hl);
  shape.lineTo(hw, 0);
  shape.lineTo(0, -hl);
  shape.lineTo(-hw, 0);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: inch(0.04),
    bevelEnabled: true,
    bevelThickness: inch(0.015),
    bevelSize: inch(0.015),
    bevelSegments: 2
  });
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

/** Pocket castings at the outside of each pocket, joining rail sections. */
export function buildPocketCastingGeometry() {
  const pockets = createPocketLayout();
  const parts = [];
  for (const pocket of pockets) {
    const points = [];
    if (pocket.type === 'corner') {
      const cx = pocket.sx * OUTER_X;
      const cz = pocket.sz * OUTER_Z;
      const r = inch(2.2);
      points.push(...roundedRect(r, r, inch(0.7), 6).map(([x, z]) => [x + cx - pocket.sx * r * 0.55, z + cz - pocket.sz * r * 0.55]));
    } else {
      const cz = pocket.sz * OUTER_Z;
      points.push(...roundedRect(inch(3.6), inch(1.7), inch(0.6), 6).map(([x, z]) => [x, z + cz - pocket.sz * inch(1.0)]));
    }
    parts.push({
      id: pocket.id,
      geometry: extrudePolygon(points, CAP_TOP + inch(0.015), -inch(2.4), { uvScale: 2 })
    });
  }
  return parts;
}

export const RAIL_OUTER = Object.freeze({ x: OUTER_X, z: OUTER_Z, top: CAP_TOP });
export { cushionTopHeight };
