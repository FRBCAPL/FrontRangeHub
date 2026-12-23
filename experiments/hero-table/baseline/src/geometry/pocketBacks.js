import { DIMENSIONS, inch } from '../spec/dimensions.js';
import { createPocketLayout } from './pocketLayout.js';
import { slateOpening } from './bed.js';
import { MeshBuilder } from './meshBuilder.js';

/**
 * Curved leather backing behind each pocket opening.
 * It rises from the slate opening to just below the rail cap and follows
 * the curved pocket outline, so the back of the pocket is rounded.
 */
export function buildPocketBackGeometry() {
  const builder = new MeshBuilder();
  const top = DIMENSIONS.rail.capHeightAboveCloth - inch(0.04);
  const bottom = -DIMENSIONS.pockets.slateThickness - inch(5.5);
  const draft = Math.tan((DIMENSIONS.pockets.backDraftDeg * Math.PI) / 180);

  for (const pocket of createPocketLayout()) {
    const opening = slateOpening(pocket, 28);
    const points = opening.points;
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      const topShift = 0;
      const lowerShift = draft * (top - bottom) * 0.18;
      const topA = [a[0] + pocket.outward.x * (inch(0.12) + topShift), top, a[1] + pocket.outward.z * (inch(0.12) + topShift)];
      const topB = [b[0] + pocket.outward.x * (inch(0.12) + topShift), top, b[1] + pocket.outward.z * (inch(0.12) + topShift)];
      const lowA = [a[0] + pocket.outward.x * (inch(0.12) + lowerShift), bottom, a[1] + pocket.outward.z * (inch(0.12) + lowerShift)];
      const lowB = [b[0] + pocket.outward.x * (inch(0.12) + lowerShift), bottom, b[1] + pocket.outward.z * (inch(0.12) + lowerShift)];

      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const length = Math.hypot(dx, dz) || 1;
      let nx = -dz / length;
      let nz = dx / length;
      const mx = (a[0] + b[0]) / 2;
      const mz = (a[1] + b[1]) / 2;
      if (nx * (pocket.mouthMid.x - mx) + nz * (pocket.mouthMid.z - mz) < 0) {
        nx = -nx;
        nz = -nz;
      }
      const n = [nx, 0, nz];
      builder.quad(topA, topB, lowB, lowA, n, n, n, n, [i / points.length, 1], [(i + 1) / points.length, 1], [(i + 1) / points.length, 0], [i / points.length, 0]);

      // Rounded lip along the top of the pocket back.
      const lipA = [topA[0] + pocket.outward.x * inch(0.12), top + inch(0.02), topA[2] + pocket.outward.z * inch(0.12)];
      const lipB = [topB[0] + pocket.outward.x * inch(0.12), top + inch(0.02), topB[2] + pocket.outward.z * inch(0.12)];
      const up = [0, 1, 0];
      builder.quad(topA, topB, lipB, lipA, up, up, up, up, [0, 0], [1, 0], [1, 1], [0, 1]);
    }
  }

  const geometry = builder.build();
  geometry.computeVertexNormals();
  return geometry;
}
