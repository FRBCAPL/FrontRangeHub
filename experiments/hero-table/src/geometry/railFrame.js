import { DIMENSIONS, inch } from '../spec/dimensions.js';
import { createPocketLayout, PLAYING_HALF, facingEnd } from './pocketLayout.js';
import { slateOpening } from './bed.js';
import { extrudePolygon, roundedRect } from './meshBuilder.js';

const OUTER_X = PLAYING_HALF.x + DIMENSIONS.rail.widthIncludingCushion;
const OUTER_Z = PLAYING_HALF.z + DIMENSIONS.rail.widthIncludingCushion;
const CUSHION_BACK = DIMENSIONS.cushion.width;

function offset(point, direction, distance) {
  return [point.x + direction.x * distance, point.z + direction.z * distance];
}

/**
 * Boundary between the wooden rail and the cushion/pocket region.
 * It follows the back of each cushion and curves around the back of each pocket,
 * so the pocket opening remains open through the rail.
 */
export function railInnerOutline() {
  const pockets = createPocketLayout();
  const byId = Object.fromEntries(pockets.map((pocket) => [pocket.id, pocket]));
  const outline = [];

  const cushionBackPoint = (tip, outward) => offset(tip, outward, CUSHION_BACK);

  const pocketBack = (pocket) => {
    const opening = slateOpening(pocket, 24);
    // Move the pocket curve outward so a narrow wooden rim surrounds the liner.
    return opening.points.map(([x, z]) => [
      x + pocket.outward.x * inch(0.18),
      z + pocket.outward.z * inch(0.18)
    ]);
  };

  const addCorner = (pocket, firstTipIndex, firstOutward, secondOutward) => {
    const firstTip = pocket.tips[firstTipIndex];
    const secondTip = pocket.tips[1 - firstTipIndex];
    outline.push(cushionBackPoint(firstTip, firstOutward));
    const firstEnd = facingEnd(firstTip, pocket.facings[firstTipIndex], inch(2));
    outline.push(offset(firstEnd, firstOutward, CUSHION_BACK * 0.55));
    const curve = pocketBack(pocket);
    const curveStart = curve[0];
    const distanceToFirst = Math.hypot(curveStart[0] - firstEnd.x, curveStart[1] - firstEnd.z);
    const distanceToSecond = Math.hypot(curve[curve.length - 1][0] - firstEnd.x, curve[curve.length - 1][1] - firstEnd.z);
    const ordered = distanceToFirst <= distanceToSecond ? curve : [...curve].reverse();
    outline.push(...ordered);
    const secondEnd = facingEnd(secondTip, pocket.facings[1 - firstTipIndex], inch(2));
    outline.push(offset(secondEnd, secondOutward, CUSHION_BACK * 0.55));
    outline.push(cushionBackPoint(secondTip, secondOutward));
  };

  const addSide = (pocket, firstTipIndex) => {
    const outward = pocket.outward;
    const firstTip = pocket.tips[firstTipIndex];
    const secondTip = pocket.tips[1 - firstTipIndex];
    outline.push(cushionBackPoint(firstTip, outward));
    const firstEnd = facingEnd(firstTip, pocket.facings[firstTipIndex], inch(2));
    outline.push(offset(firstEnd, outward, CUSHION_BACK * 0.7));
    const curve = pocketBack(pocket);
    const distanceToFirst = Math.hypot(curve[0][0] - firstEnd.x, curve[0][1] - firstEnd.z);
    const distanceToSecond = Math.hypot(curve[curve.length - 1][0] - firstEnd.x, curve[curve.length - 1][1] - firstEnd.z);
    outline.push(...(distanceToFirst <= distanceToSecond ? curve : [...curve].reverse()));
    const secondEnd = facingEnd(secondTip, pocket.facings[1 - firstTipIndex], inch(2));
    outline.push(offset(secondEnd, outward, CUSHION_BACK * 0.7));
    outline.push(cushionBackPoint(secondTip, outward));
  };

  // Same traversal as the bed outline.
  addCorner(byId['corner-head-south'], 1, { x: -1, z: 0 }, { x: 0, z: -1 });
  addSide(byId['side-south'], 0);
  addCorner(byId['corner-foot-south'], 0, { x: 0, z: -1 }, { x: 1, z: 0 });
  addCorner(byId['corner-foot-north'], 1, { x: 1, z: 0 }, { x: 0, z: 1 });
  addSide(byId['side-north'], 1);
  addCorner(byId['corner-head-north'], 0, { x: 0, z: 1 }, { x: -1, z: 0 });

  return outline;
}

export function buildRailFrameGeometry() {
  const outer = roundedRect(OUTER_X, OUTER_Z, inch(1.1), 10);
  const inner = railInnerOutline();
  const top = DIMENSIONS.rail.capHeightAboveCloth;
  const bottom = -inch(1.6);
  const geometry = extrudePolygon(outer, top, bottom, { holes: [inner], uvScale: 1 });

  // Grain runs along each rail: texture coordinate across the rail follows the
  // distance from the outer edge, and the lengthwise coordinate follows the rail.
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const onShortRail = Math.abs(normal.getX(i)) > 0.7 || Math.abs(x) > OUTER_X - inch(5.5) && Math.abs(z) < OUTER_Z - inch(5.5);
    if (onShortRail) uv.setXY(i, z * 0.55, x * 5.5);
    else uv.setXY(i, x * 0.55, z * 5.5);
  }
  uv.needsUpdate = true;
  return geometry;
}

export const RAIL_FRAME_OUTER = Object.freeze({ x: OUTER_X, z: OUTER_Z });
