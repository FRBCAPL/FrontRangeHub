import * as T from 'three';
import { D, L, R, U, pockets, radius, tableToWorld, worldToTable } from './roomModel.js';

const CALL_POCKETS = [
  { id: 'top-left', callX: 18, callY: 16, callR: 20 },
  { id: 'top-right', callX: 582, callY: 16, callR: 20 },
  { id: 'bottom-left', callX: 18, callY: 284, callR: 20 },
  { id: 'bottom-right', callX: 582, callY: 284, callR: 20 },
  { id: 'top-center', callX: (L + R) / 2, callY: 11, callR: 18 },
  { id: 'bottom-center', callX: (L + R) / 2, callY: 287, callR: 18 }
];

function pocketCall(table) {
  return CALL_POCKETS.find((pocket) => Math.hypot(pocket.callX - table.x, pocket.callY - table.y) < pocket.callR) || null;
}

function onFeltOrRail(table) {
  return table.x >= L - 18 && table.x <= R + 18 && table.y >= U - 18 && table.y <= D + 18;
}

function projectWorld(camera, canvas, world) {
  const projected = new T.Vector3(world.x, world.y, world.z).project(camera);
  if (projected.z > 1) return null;
  const rect = canvas.getBoundingClientRect();
  return {
    x: rect.left + (projected.x * 0.5 + 0.5) * rect.width,
    y: rect.top + (-projected.y * 0.5 + 0.5) * rect.height
  };
}

function nearestScreenPocket(camera, canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const threshold = Math.max(22, Math.min(rect.width, rect.height) * 0.045);
  let best = null;
  let bestDist = threshold;
  for (const pocket of pockets) {
    const call = CALL_POCKETS.find((item) => item.id === pocket.id);
    if (!call) continue;
    const world = tableToWorld(pocket.x, pocket.y, 0.01);
    const screen = projectWorld(camera, canvas, world);
    if (!screen) continue;
    const dist = Math.hypot(screen.x - clientX, screen.y - clientY);
    if (dist < bestDist) {
      bestDist = dist;
      best = call;
    }
  }
  return best;
}

/**
 * Convert a screen point into table coordinates for the existing Play Pool handlers.
 * Ball meshes win over the felt plane so a raised ball can still be grabbed.
 * Pocket openings map back to the production call points, including in perspective.
 */
export function projectRoomPointer({ camera, canvas, models, clientX, clientY }) {
  if (!camera || !canvas) return null;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const ndc = new T.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  const raycaster = new T.Raycaster();
  raycaster.setFromCamera(ndc, camera);

  const visible = (models || []).filter((model) => model?.b?.visible);
  const ballHits = raycaster.intersectObjects(visible.map((model) => model.b), false);
  if (ballHits.length) {
    const hit = visible.find((model) => model.b === ballHits[0].object);
    if (hit) {
      return {
        x: hit.tableX,
        y: hit.tableY,
        ballId: hit.ballId,
        kind: 'ball'
      };
    }
  }

  const screenPocket = nearestScreenPocket(camera, canvas, clientX, clientY);
  if (screenPocket) {
    return { x: screenPocket.callX, y: screenPocket.callY, pocketId: screenPocket.id, kind: 'pocket' };
  }

  const plane = new T.Plane(new T.Vector3(0, 1, 0), -radius);
  const point = raycaster.ray.intersectPlane(plane, new T.Vector3());
  if (!point) return null;
  const table = worldToTable(point);
  const pocket = pocketCall(table);
  if (pocket) {
    return { x: pocket.callX, y: pocket.callY, pocketId: pocket.id, kind: 'pocket' };
  }
  if (!onFeltOrRail(table)) return null;
  return { x: table.x, y: table.y, kind: 'felt' };
}
