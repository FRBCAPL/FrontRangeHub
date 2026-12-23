import * as THREE from 'three';
import { DIMENSIONS, inch } from '../spec/dimensions.js';
import { createPocketLayout, PLAYING_HALF, facingEnd } from './pocketLayout.js';
import { MeshBuilder } from './meshBuilder.js';

const NOSE_H = DIMENSIONS.cushion.noseHeight;
const CUSHION_W = DIMENSIONS.cushion.width;
const DRAFT = (DIMENSIONS.pockets.backDraftDeg * Math.PI) / 180;

/**
 * Cushion cross-section.
 * u: distance outward from the cushion nose, toward the rail.
 * v: height above the cloth.
 * Ordered from the lower back, under the nose, around the nose, over the top, to the upper back.
 */
export function cushionProfile() {
  const pts = [];
  const noseRadius = inch(0.16);
  const topBack = NOSE_H + inch(0.30);

  // Underside, relieved behind the nose.
  pts.push([CUSHION_W, inch(0.02)]);
  pts.push([inch(0.72), inch(0.10)]);
  pts.push([inch(0.34), NOSE_H - noseRadius - inch(0.30)]);
  pts.push([noseRadius * 0.55, NOSE_H - noseRadius * 0.95]);

  // Rounded nose.
  const noseCenterU = noseRadius;
  const noseCenterV = NOSE_H;
  for (let i = 0; i <= 10; i += 1) {
    const a = -Math.PI * 0.62 + (i / 10) * Math.PI * 1.05;
    pts.push([
      noseCenterU - Math.cos(a) * noseRadius,
      noseCenterV + Math.sin(a) * noseRadius
    ]);
  }

  // Upper slope rising toward the rail.
  pts.push([inch(0.55), NOSE_H + inch(0.16)]);
  pts.push([inch(1.15), NOSE_H + inch(0.25)]);
  pts.push([CUSHION_W - inch(0.08), topBack - inch(0.01)]);
  pts.push([CUSHION_W, topBack]);

  // Back face against the rail liner, down to the start.
  pts.push([CUSHION_W, inch(0.02)]);
  return pts;
}

function profileNormals(profile) {
  const normals = [];
  for (let i = 0; i < profile.length; i += 1) {
    const prev = profile[Math.max(0, i - 1)];
    const next = profile[Math.min(profile.length - 1, i + 1)];
    const du = next[0] - prev[0];
    const dv = next[1] - prev[1];
    const len = Math.hypot(du, dv) || 1;
    // Perpendicular in the profile plane; orientation checked after sweep.
    normals.push([dv / len, -du / len]);
  }
  return normals;
}

/**
 * Cushion runs. Each run follows a straight nose line.
 * outward: horizontal direction from playing surface into the cushion.
 * ends describe the pocket cut at each end.
 */
export function cushionRuns() {
  const pockets = createPocketLayout();
  const byId = Object.fromEntries(pockets.map((p) => [p.id, p]));
  const runs = [];
  const facingLength = inch(2.4);

  const cornerTip = (id, which) => byId[id].tips[which];
  const cornerFacing = (id, which) => byId[id].facings[which];

  for (const sz of [-1, 1]) {
    const sideName = sz > 0 ? 'north' : 'south';
    const side = byId[`side-${sideName}`];
    const headCorner = byId[`corner-head-${sideName}`];
    const footCorner = byId[`corner-foot-${sideName}`];

    // Head half of the long rail: from head corner long-tip to side pocket tip A.
    runs.push({
      id: `long-${sideName}-head`,
      start: headCorner.tips[0],
      end: side.tips[0],
      along: { x: 1, z: 0 },
      outward: { x: 0, z: sz },
      startCut: { direction: headCorner.facings[0], towardPocket: { x: -1, z: 0 } },
      endCut: { direction: side.facings[0], towardPocket: { x: 1, z: 0 } },
      facingLength
    });

    // Foot half.
    runs.push({
      id: `long-${sideName}-foot`,
      start: side.tips[1],
      end: footCorner.tips[0],
      along: { x: 1, z: 0 },
      outward: { x: 0, z: sz },
      startCut: { direction: side.facings[1], towardPocket: { x: -1, z: 0 } },
      endCut: { direction: footCorner.facings[0], towardPocket: { x: 1, z: 0 } },
      facingLength
    });
    void cornerTip;
    void cornerFacing;
  }

  for (const sx of [-1, 1]) {
    const endName = sx > 0 ? 'foot' : 'head';
    const south = byId[`corner-${endName}-south`];
    const north = byId[`corner-${endName}-north`];
    runs.push({
      id: `short-${endName}`,
      start: south.tips[1],
      end: north.tips[1],
      along: { x: 0, z: 1 },
      outward: { x: sx, z: 0 },
      startCut: { direction: south.facings[1], towardPocket: { x: 0, z: -1 } },
      endCut: { direction: north.facings[1], towardPocket: { x: 0, z: 1 } },
      facingLength
    });
  }
  return runs;
}

function pointOnRun(run, t, u, v) {
  const x = run.start.x + (run.end.x - run.start.x) * t + run.outward.x * u;
  const z = run.start.z + (run.end.z - run.start.z) * t + run.outward.z * u;
  return [x, v, z];
}

/**
 * Move a profile point at an end onto the pocket-facing plane.
 * The facing plane contains the facing direction and leans outward with height
 * according to the back draft.
 */
function projectToCut(run, point, endName, u, v) {
  const cut = endName === 'start' ? run.startCut : run.endCut;
  const tip = endName === 'start' ? run.start : run.end;
  const dir = cut.direction;

  // Plane normal horizontal component is perpendicular to facing direction.
  let nx = -dir.z;
  let nz = dir.x;
  // Choose normal pointing from the pocket side toward the cushion body.
  const body = endName === 'start'
    ? { x: run.end.x - run.start.x, z: run.end.z - run.start.z }
    : { x: run.start.x - run.end.x, z: run.start.z - run.end.z };
  if (nx * body.x + nz * body.z < 0) {
    nx = -nx;
    nz = -nz;
  }

  // Back draft: lower part of facing recedes away from the playing area.
  // Shift the plane outward as height decreases from the nose.
  const draftShift = Math.tan(DRAFT) * Math.max(0, NOSE_H - v);
  const planeX = tip.x + run.outward.x * draftShift;
  const planeZ = tip.z + run.outward.z * draftShift;

  // Intersect the line through the uncut point parallel to the cushion with the plane.
  const ax = run.along.x;
  const az = run.along.z;
  const denom = nx * ax + nz * az;
  if (Math.abs(denom) < 1e-6) return point;
  const s = (nx * (planeX - point[0]) + nz * (planeZ - point[2])) / denom;
  return [point[0] + ax * s, point[1], point[2] + az * s];
}

export function buildCushionGeometry() {
  const profile = cushionProfile();
  const normals2 = profileNormals(profile);
  const builder = new MeshBuilder();
  const runs = cushionRuns();
  const sections = 28;

  for (const run of runs) {
    const length = Math.hypot(run.end.x - run.start.x, run.end.z - run.start.z);
    const rings = [];
    for (let s = 0; s <= sections; s += 1) {
      const t = s / sections;
      const ring = profile.map(([u, v], i) => {
        let p = pointOnRun(run, t, u, v);
        // Blend end cuts only near the ends.
        const endZone = Math.min(0.2, inch(3.2) / Math.max(length, 1e-6));
        if (t < endZone) {
          const projected = projectToCut(run, p, 'start', u, v);
          const blend = 1 - t / endZone;
          p = [
            p[0] + (projected[0] - p[0]) * blend,
            p[1],
            p[2] + (projected[2] - p[2]) * blend
          ];
        } else if (t > 1 - endZone) {
          const projected = projectToCut(run, p, 'end', u, v);
          const blend = (t - (1 - endZone)) / endZone;
          p = [
            p[0] + (projected[0] - p[0]) * blend,
            p[1],
            p[2] + (projected[2] - p[2]) * blend
          ];
        }
        const n2 = normals2[i];
        const n = [
          run.outward.x * n2[0],
          n2[1],
          run.outward.z * n2[0]
        ];
        return { p, n, u, v };
      });
      rings.push(ring);
    }

    for (let s = 0; s < sections; s += 1) {
      for (let i = 0; i < profile.length - 1; i += 1) {
        const a = rings[s][i];
        const b = rings[s + 1][i];
        const c = rings[s + 1][i + 1];
        const d = rings[s][i + 1];
        const v0 = i / (profile.length - 1);
        const v1 = (i + 1) / (profile.length - 1);
        builder.quad(
          a.p, b.p, c.p, d.p,
          a.n, b.n, c.n, d.n,
          [s / sections * length * 2, v0],
          [(s + 1) / sections * length * 2, v0],
          [(s + 1) / sections * length * 2, v1],
          [s / sections * length * 2, v1]
        );
      }
    }

    // Pocket facing caps at both ends, including facing thickness appearance.
    for (const endName of ['start', 'end']) {
      const ring = endName === 'start' ? rings[0] : rings[rings.length - 1];
      const center = ring.reduce(
        (acc, item) => [acc[0] + item.p[0] / ring.length, acc[1] + item.p[1] / ring.length, acc[2] + item.p[2] / ring.length],
        [0, 0, 0]
      );
      for (let i = 0; i < ring.length - 1; i += 1) {
        const a = ring[i].p;
        const b = ring[i + 1].p;
        const n = faceNormalSafe(center, a, b, endName);
        builder.triangle(center, a, b, n, n, n, [0.5, 0.5], [a[0], a[1]], [b[0], b[1]]);
      }
    }
  }

  const geometry = builder.build();
  geometry.computeVertexNormals();
  return geometry;
}

function faceNormalSafe(a, b, c) {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const len = Math.hypot(...n) || 1;
  return [n[0] / len, n[1] / len, n[2] / len];
}

/** Facing strips extending from each jaw tip along the facing direction. */
export function buildFacingGeometry() {
  const pockets = createPocketLayout();
  const builder = new MeshBuilder();
  const length = inch(2.2);
  const thickness = DIMENSIONS.pockets.facingThickness;
  const top = NOSE_H + inch(0.28);

  for (const pocket of pockets) {
    pocket.tips.forEach((tip, index) => {
      const dir = pocket.facings[index];
      const end = facingEnd(tip, dir, length);
      // Facing normal points toward pocket opening.
      let nx = -dir.z;
      let nz = dir.x;
      const toMidX = pocket.mouthMid.x - tip.x;
      const toMidZ = pocket.mouthMid.z - tip.z;
      if (nx * toMidX + nz * toMidZ < 0) {
        nx = -nx;
        nz = -nz;
      }
      const lean = Math.tan(DRAFT);
      const topA = [tip.x, top, tip.z];
      const topB = [end.x, top, end.z];
      const bottomShift = lean * top;
      // Bottom recedes opposite the opening, away from pocket interior? Back draft undercuts.
      const botA = [tip.x - nx * bottomShift * 0 + pocket.outward.x * bottomShift, 0, tip.z + pocket.outward.z * bottomShift];
      const botB = [end.x + pocket.outward.x * bottomShift, 0, end.z + pocket.outward.z * bottomShift];
      const n = [nx, 0, nz];
      builder.quad(topA, topB, botB, botA, n, n, n, n, [0, 1], [1, 1], [1, 0], [0, 0]);

      // Thickness edge.
      const ox = -nx * thickness;
      const oz = -nz * thickness;
      const topA2 = [topA[0] + ox, topA[1], topA[2] + oz];
      const topB2 = [topB[0] + ox, topB[1], topB[2] + oz];
      builder.quad(topA, topB, topB2, topA2, [0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1]);
      const nBack = [-nx, 0, -nz];
      const botA2 = [botA[0] + ox, 0, botA[2] + oz];
      const botB2 = [botB[0] + ox, 0, botB[2] + oz];
      builder.quad(topA2, topB2, botB2, botA2, nBack, nBack, nBack, nBack, [0, 1], [1, 1], [1, 0], [0, 0]);
    });
  }
  const geometry = builder.build();
  geometry.computeVertexNormals();
  return geometry;
}

export function cushionTopHeight() {
  return NOSE_H + inch(0.30);
}

export { PLAYING_HALF, THREE };
