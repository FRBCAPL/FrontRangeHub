/**
 * Straight Pool subsequent-rack physical placement (CSI 6-8 / 6-9 / Fig 6-2).
 * Rules decide *when*; this module only places balls.
 */
import {
  BALL_RADIUS,
  KITCHEN_LEFT,
  KITCHEN_RIGHT,
  KITCHEN_TOP,
  KITCHEN_BOTTOM
} from '../constants.js';
import {
  createStraightPoolSubsequentRack,
  createStraightPoolRack
} from '../gameRules.js';
import {
  classifyCueZone,
  classifyFifteenthZone,
  resolveSubsequentRackPlacement,
  spotCoords,
  PLACE,
  CUE_ZONE
} from '../rules/straightPoolLogic.js';
import { clonePhysicalTable, normalizeBall, normalizeCue, DEFAULT_BREAK_CUE } from './physicalTable.js';

export const STRAIGHT_POOL_PLACEMENT_VERSION = '7.0';

/**
 * Apply CSI subsequent 14-ball rack onto the current table.
 * @param {object} args
 * @param {object} args.table  post-physics table (1 ball may remain, or 0 if 15th pocketed)
 * @param {() => number} [args.random]
 */
export function applyStraightSubsequentRack({ table, random }) {
  const notes = [];
  const src = clonePhysicalTable(table);
  const balls = (src.balls || []).map((b) => ({ ...b }));
  const cue = { ...src.cueBall };

  const live = balls.filter((b) => b.visible !== false && !b.pocketed);
  const pocketed = balls.filter((b) => b.pocketed || b.visible === false);

  // Fail closed: subsequent-14 must not run with a full table (false kitchen BIH after a make).
  if (live.length > 2) {
    return {
      ok: false,
      errors: [`subsequent-too-many-live-${live.length}`],
      notes: [...notes, 'subsequent-refused-too-many-live']
    };
  }

  let fifteenth = null;
  if (live.length === 1) {
    fifteenth = live[0];
  } else if (live.length === 0) {
    fifteenth = null; // both 14th+15th pocketed
  } else if (live.length > 1) {
    // Prefer lowest id among live as break ball if more than one somehow remain.
    fifteenth = [...live].sort((a, b) => a.id - b.id)[0];
    notes.push('subsequent-multiple-live-picked-lowest');
  }

  const fifteenthZone = fifteenth
    ? classifyFifteenthZone(fifteenth)
    : 'pocketed';
  const cueZone = (!cue.visible)
    ? CUE_ZONE.IN_RACK
    : classifyCueZone(cue);
  const placement = resolveSubsequentRackPlacement(cueZone, fifteenthZone);

  const fifteenthId = fifteenth?.id
    ?? (pocketed.map((b) => b.id).sort((a, b) => a - b)[0]);
  if (fifteenthId == null) {
    return { ok: false, errors: ['subsequent-no-fifteenth-id'], notes };
  }

  const rackIds = balls
    .map((b) => b.id)
    .filter((id) => id !== fifteenthId)
    .sort((a, b) => a - b);

  let racked;
  try {
    if (placement.fullFifteenRack && !fifteenth) {
      // 15th pocketed → rack all 15 with apex occupied? CSI: when 15th pocketed,
      // 15th goes to foot spot and remaining 14 are racked with apex vacant —
      // wait: foot spot IS the apex. So 15th on foot spot means it's the apex ball
      // of a full triangle. Practical approach matching common CSI reading:
      // rack 14 with apex vacant, then place 15th per table (foot).
      // When fullFifteenRack and 15th pocketed, place 15th on foot after 14-rack.
      racked = createStraightPoolSubsequentRack(rackIds.length === 14 ? rackIds : padFourteen(rackIds, fifteenthId), random);
    } else {
      const ids14 = rackIds.length === 14
        ? rackIds
        : padFourteen(balls.map((b) => b.id).filter((id) => id !== fifteenthId), fifteenthId);
      racked = createStraightPoolSubsequentRack(ids14, random);
    }
  } catch (err) {
    return { ok: false, errors: [String(err?.message || err)], notes };
  }

  // Build full ball list: racked 14 + fifteenth placement.
  const byId = new Map();
  for (const b of balls) byId.set(b.id, { ...b });
  for (const b of racked) {
    byId.set(b.id, normalizeBall({
      ...byId.get(b.id),
      ...b,
      pocketed: false,
      visible: true,
      wasPocketedBeforeShot: false,
      pocketedPocket: null,
      vx: 0,
      vy: 0,
      isMoving: false
    }));
  }

  // Place fifteenth.
  const fifteenthPlace = placement.fifteenth;
  let fifteenthBall = byId.get(fifteenthId) || {
    id: fifteenthId,
    x: 0,
    y: 0
  };
  if (fifteenthPlace === PLACE.STAY && fifteenth && !fifteenth.pocketed) {
    fifteenthBall = normalizeBall({
      ...fifteenthBall,
      ...fifteenth,
      pocketed: false,
      visible: true,
      vx: 0,
      vy: 0,
      isMoving: false,
      pocketedPocket: null
    });
  } else {
    const coords = spotCoords(fifteenthPlace === PLACE.STAY ? PLACE.FOOT : fifteenthPlace)
      || spotCoords(PLACE.FOOT);
    fifteenthBall = normalizeBall({
      ...fifteenthBall,
      x: coords.x,
      y: coords.y,
      pocketed: false,
      visible: true,
      vx: 0,
      vy: 0,
      isMoving: false,
      pocketedPocket: null
    });
  }
  byId.set(fifteenthId, fifteenthBall);

  // Ensure all 15 present.
  for (let id = 1; id <= 15; id += 1) {
    if (!byId.has(id)) {
      const coords = spotCoords(PLACE.FOOT);
      byId.set(id, normalizeBall({
        id,
        x: coords.x,
        y: coords.y + (id * 0.01),
        pocketed: false,
        visible: true
      }));
      notes.push(`filled-missing-${id}`);
    }
  }

  let nextCue = normalizeCue({
    ...DEFAULT_BREAK_CUE,
    ...cue,
    vx: 0,
    vy: 0,
    isMoving: false,
    visible: true
  });

  if (placement.cue === PLACE.KITCHEN) {
    const placed = placeCueInKitchen([...byId.values()], nextCue);
    if (!placed.ok) return { ok: false, errors: placed.errors, notes };
    nextCue = placed.cueBall;
    notes.push('cue-kitchen');
  } else if (placement.cue === PLACE.HEAD || placement.cue === PLACE.CENTER) {
    const coords = spotCoords(placement.cue);
    nextCue = normalizeCue({
      ...nextCue,
      x: coords.x,
      y: coords.y,
      ballInHand: false,
      region: null
    });
    notes.push(`cue-${placement.cue}`);
  } else {
    // stay
    nextCue = normalizeCue({
      ...nextCue,
      ballInHand: false,
      region: null
    });
    notes.push('cue-stay');
  }

  // Nudge fifteenth if overlapping cue.
  const fif = byId.get(fifteenthId);
  if (Math.hypot(fif.x - nextCue.x, fif.y - nextCue.y) < BALL_RADIUS * 2) {
    const coords = spotCoords(PLACE.CENTER);
    byId.set(fifteenthId, normalizeBall({ ...fif, x: coords.x, y: coords.y }));
    notes.push('fifteenth-nudge-center');
  }

  return {
    ok: true,
    table: {
      ...src,
      tableRackGeneration: (src.tableRackGeneration || 0) + 1,
      balls: [...byId.values()].sort((a, b) => a.id - b.id),
      cueBall: nextCue,
      completeBallList: true
    },
    notes: [...notes, 'subsequent-14-applied', `fifteenth-zone:${fifteenthZone}`, `cue-zone:${cueZone}`],
    placement
  };
}

function padFourteen(ids, excludeId) {
  const set = new Set(ids);
  for (let id = 1; id <= 15 && set.size < 14; id += 1) {
    if (id !== excludeId) set.add(id);
  }
  return [...set].slice(0, 14);
}

function placeCueInKitchen(balls, cue) {
  const live = (balls || []).filter(
    (b) => b.visible && !b.pocketed && Number.isFinite(b.x) && Number.isFinite(b.y)
  );
  const gap = BALL_RADIUS * 2.15;
  const midY = (KITCHEN_TOP + KITCHEN_BOTTOM) / 2;
  const midX = (KITCHEN_LEFT + KITCHEN_RIGHT) / 2;
  const candidates = [{ x: midX, y: midY }];
  for (let i = 0; i < 8; i += 1) {
    candidates.push({
      x: midX - i * BALL_RADIUS * 1.1,
      y: midY + ((i % 2) * 2 - 1) * BALL_RADIUS * 1.2
    });
  }
  const spot = candidates.find((c) => live.every(
    (b) => Math.hypot(b.x - c.x, b.y - c.y) >= gap - 0.5
  ));
  if (!spot) return { ok: false, errors: ['bih-no-free-position-kitchen'] };
  return {
    ok: true,
    cueBall: normalizeCue({
      ...cue,
      x: spot.x,
      y: spot.y,
      vx: 0,
      vy: 0,
      visible: true,
      isMoving: false,
      ballInHand: true,
      region: 'kitchen',
      placementCommitted: true
    })
  };
}

/**
 * Full 15-ball opening-style rack (violations / 6-18 / stalemate).
 */
export function applyStraightOpeningRerack({ table, random }) {
  const gen = (table?.tableRackGeneration || 0) + 1;
  const balls = createStraightPoolRack(random).map((b) => normalizeBall(b));
  const cueBall = normalizeCue({
    ...DEFAULT_BREAK_CUE,
    originalX: DEFAULT_BREAK_CUE.x,
    originalY: DEFAULT_BREAK_CUE.y,
    ballInHand: true,
    region: 'kitchen'
  });
  return {
    ok: true,
    table: {
      physicsEngineVersion: table?.physicsEngineVersion,
      tableRackGeneration: gen,
      balls,
      cueBall,
      completeBallList: true
    },
    notes: ['straight-opening-rerack']
  };
}
