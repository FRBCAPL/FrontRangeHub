/**
 * Pocket reference geometry in the horizontal plane.
 * Coordinates: x along table length, z along table width. Units: meters.
 *
 * Cut-angle convention:
 * The specified angle is measured between the straight cushion nose and the
 * pocket facing. The facing therefore departs from the continuation of the
 * cushion toward the corner or pocket by (180° - cut angle).
 */
import { DIMENSIONS } from '../spec/dimensions.js';

const HALF_L = DIMENSIONS.playingSurface.length / 2;
const HALF_W = DIMENSIONS.playingSurface.width / 2;

const deg = (value) => (value * Math.PI) / 180;

function normalize(v) {
  const length = Math.hypot(v.x, v.z) || 1;
  return { x: v.x / length, z: v.z / length };
}

function add(a, b, scale = 1) {
  return { x: a.x + b.x * scale, z: a.z + b.z * scale };
}

function rotate(v, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: v.x * c - v.z * s, z: v.x * s + v.z * c };
}

/**
 * Direction of a facing leaving its tip.
 * `towardPocketAlongRail` points from the tip toward the pocket along the nose.
 * `outward` points from the playing surface through the cushion.
 */
function facingDirection(towardPocketAlongRail, outward, cutAngleDeg) {
  const turn = deg(180 - cutAngleDeg);
  // Rotate the rail direction toward the outward side by the departure angle.
  const cross = towardPocketAlongRail.x * outward.z - towardPocketAlongRail.z * outward.x;
  const signed = cross >= 0 ? turn : -turn;
  return normalize(rotate(towardPocketAlongRail, signed));
}

function cornerPocket(sx, sz) {
  const mouth = DIMENSIONS.pockets.cornerMouth;
  const offset = mouth / Math.SQRT2;
  const corner = { x: sx * HALF_L, z: sz * HALF_W };

  // Tip on the long-rail nose (constant z), set back from the corner along x.
  const tipLong = { x: sx * (HALF_L - offset), z: sz * HALF_W };
  // Tip on the short-rail nose (constant x), set back from the corner along z.
  const tipShort = { x: sx * HALF_L, z: sz * (HALF_W - offset) };

  const longFacing = facingDirection(
    { x: sx, z: 0 },
    { x: 0, z: sz },
    DIMENSIONS.pockets.cornerCutAngleDeg
  );
  const shortFacing = facingDirection(
    { x: 0, z: sz },
    { x: sx, z: 0 },
    DIMENSIONS.pockets.cornerCutAngleDeg
  );

  const mouthMid = {
    x: (tipLong.x + tipShort.x) / 2,
    z: (tipLong.z + tipShort.z) / 2
  };
  const outward = normalize({ x: sx, z: sz });
  const slatePoint = add(mouthMid, outward, DIMENSIONS.pockets.cornerShelf);

  return {
    id: `corner-${sx > 0 ? 'foot' : 'head'}-${sz > 0 ? 'north' : 'south'}`,
    type: 'corner',
    sx,
    sz,
    corner,
    tips: [tipLong, tipShort],
    facings: [longFacing, shortFacing],
    mouthMid,
    outward,
    slatePoint,
    shelf: DIMENSIONS.pockets.cornerShelf,
    mouth
  };
}

function sidePocket(sz) {
  const mouth = DIMENSIONS.pockets.sideMouth;
  const tipA = { x: -mouth / 2, z: sz * HALF_W };
  const tipB = { x: mouth / 2, z: sz * HALF_W };

  const facingA = facingDirection(
    { x: 1, z: 0 },
    { x: 0, z: sz },
    DIMENSIONS.pockets.sideCutAngleDeg
  );
  const facingB = facingDirection(
    { x: -1, z: 0 },
    { x: 0, z: sz },
    DIMENSIONS.pockets.sideCutAngleDeg
  );

  const mouthMid = { x: 0, z: sz * HALF_W };
  const outward = { x: 0, z: sz };
  const slatePoint = add(mouthMid, outward, DIMENSIONS.pockets.sideShelf);

  return {
    id: `side-${sz > 0 ? 'north' : 'south'}`,
    type: 'side',
    sz,
    tips: [tipA, tipB],
    facings: [facingA, facingB],
    mouthMid,
    outward,
    slatePoint,
    shelf: DIMENSIONS.pockets.sideShelf,
    mouth
  };
}

export function createPocketLayout() {
  return [
    cornerPocket(-1, -1),
    cornerPocket(-1, 1),
    cornerPocket(1, -1),
    cornerPocket(1, 1),
    sidePocket(-1),
    sidePocket(1)
  ];
}

export function facingEnd(tip, direction, length) {
  return add(tip, direction, length);
}

export const PLAYING_HALF = Object.freeze({ x: HALF_L, z: HALF_W });

/** Angle between cushion nose and facing, for validation. */
export function measuredCutAngle(towardPocketAlongRail, facing) {
  const away = { x: -towardPocketAlongRail.x, z: -towardPocketAlongRail.z };
  const dot = away.x * facing.x + away.z * facing.z;
  return (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI;
}
