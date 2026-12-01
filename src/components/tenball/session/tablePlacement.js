/**
 * Phase 4C — physical table placement helpers.
 * Rules decide *which* balls to spot / BIH / rerack; this module only places them.
 * Does not encode discipline-specific foul or scoring decisions.
 */
import {
  BALL_RADIUS,
  FOOT_SPOT_X,
  FOOT_SPOT_Y,
  KITCHEN_LEFT,
  KITCHEN_RIGHT,
  KITCHEN_TOP,
  KITCHEN_BOTTOM
} from '../constants.js';
import { spotMoneyBall } from '../gameRules.js';
import { spotObjectBalls } from '../onePocketLogic.js';
import { createInitialPhysicalTable, clonePhysicalTable, normalizeCue } from './physicalTable.js';
import {
  applyStraightSubsequentRack,
  applyStraightOpeningRerack
} from './straightPoolPlacement.js';

export const TABLE_PLACEMENT_VERSION = '4c.2';

/**
 * Apply a validated table patch to a post-physics table (pure).
 * Fail closed — never partially returns a half-applied placement.
 *
 * @param {object} args
 * @param {object} args.table post-physics table (completeBallList preferred)
 * @param {object} args.tablePatch from prepareSettlementProposal
 * @param {string} args.discipline
 * @returns {{ ok: true, table: object, notes: string[] } | { ok: false, errors: string[], notes?: string[] }}
 */
export function applyTablePlacement({ table, tablePatch, discipline, random }) {
  const notes = [];
  const errors = [];
  if (!table || typeof table !== 'object') {
    return { ok: false, errors: ['placement-table-missing'] };
  }
  if (!tablePatch || typeof tablePatch !== 'object') {
    return { ok: false, errors: ['placement-patch-missing'] };
  }

  if (tablePatch.rerack) {
    const reason = tablePatch.rerackReason || '';
    if (discipline === 'straightpool' && reason === 'subsequent-14') {
      const placed = applyStraightSubsequentRack({ table, random });
      if (!placed.ok) return { ok: false, errors: placed.errors, notes: [...notes, ...(placed.notes || [])] };
      return { ok: true, table: placed.table, notes: [...notes, ...placed.notes] };
    }
    if (discipline === 'straightpool' && (
      reason === 'opening-break-violation'
      || reason === 'three-successive-fouls'
      || reason === 'stalemate'
      || reason === 'deliberate-foul'
    )) {
      const placed = applyStraightOpeningRerack({ table, random });
      if (!placed.ok) return { ok: false, errors: placed.errors, notes: [...notes, ...(placed.notes || [])] };
      return { ok: true, table: placed.table, notes: [...notes, ...placed.notes] };
    }
    const gen = (table.tableRackGeneration || 0) + 1;
    notes.push('rerack-applied');
    return {
      ok: true,
      table: createInitialPhysicalTable(discipline, { tableRackGeneration: gen, random }),
      notes
    };
  }

  let next = clonePhysicalTable(table);
  const spotIds = Array.isArray(tablePatch.spotIds) ? [...new Set(tablePatch.spotIds)] : [];

  if (spotIds.length) {
    const placed = placeSpottedBalls(next, spotIds, discipline);
    if (!placed.ok) {
      return { ok: false, errors: placed.errors, notes: [...notes, ...(placed.notes || [])] };
    }
    next = placed.table;
    notes.push(...placed.notes);
  }

  if (tablePatch.cuePlacement) {
    const cue = placeCueBallInHand(next, tablePatch.cuePlacement);
    if (!cue.ok) {
      return { ok: false, errors: cue.errors, notes };
    }
    next = {
      ...next,
      cueBall: cue.cueBall
    };
    notes.push(`bih-${tablePatch.cuePlacement.region || 'anywhere'}`);
  }

  return { ok: true, table: next, notes };
}

/**
 * Spot object balls using existing helpers; fail if a free foot-spot lane is unavailable.
 */
export function placeSpottedBalls(table, spotIds, discipline) {
  const notes = [];
  const ids = [...new Set(spotIds)].filter((id) => typeof id === 'number');
  if (!ids.length) {
    return { ok: true, table: clonePhysicalTable(table), notes };
  }

  const balls = (table.balls || []).map((b) => ({ ...b }));
  for (const id of ids) {
    const ball = balls.find((b) => b.id === id);
    if (!ball && table.completeBallList) {
      return { ok: false, errors: [`spot-unknown-ball-${id}`], notes };
    }
  }

  // Single money-ball spot (rotation) prefers exact foot spot via spotMoneyBall when one id.
  if ((discipline === 'nineball' || discipline === 'tenball') && ids.length === 1) {
    const free = isFootSpotFree(balls, ids[0]);
    if (!free) {
      // Fall through to multi-spot grid search rather than overlapping.
      notes.push('foot-spot-occupied-grid-fallback');
    } else {
      const spotted = spotMoneyBall(balls, ids[0], FOOT_SPOT_X, FOOT_SPOT_Y);
      return {
        ok: true,
        table: { ...clonePhysicalTable(table), balls: spotted },
        notes: [...notes, `spot-money-${ids[0]}`]
      };
    }
  }

  const before = ids.map((id) => {
    const b = balls.find((x) => x.id === id);
    return b ? { id, x: b.x, y: b.y, pocketed: b.pocketed } : { id };
  });

  const spotted = spotObjectBalls(balls, ids, FOOT_SPOT_X, FOOT_SPOT_Y, BALL_RADIUS);

  // Fail closed if any spotted ball still overlaps a live ball beyond tolerance.
  const overlap = findSpotOverlap(spotted, ids);
  if (overlap) {
    return {
      ok: false,
      errors: [`spot-position-occupied-${overlap.id}`],
      notes: [...notes, 'occupied-spotting-position', JSON.stringify(before)]
    };
  }

  return {
    ok: true,
    table: { ...clonePhysicalTable(table), balls: spotted },
    notes: [...notes, `spot-ids-${ids.join(',')}`]
  };
}

/**
 * Default cue placement for ball-in-hand (kitchen or table center).
 * Full free-placement UX remains Phase 4D / React; this restores a legal start pose.
 */
export function placeCueBallInHand(table, cuePlacement) {
  const region = cuePlacement?.region || 'anywhere';
  const live = (table.balls || []).filter(
    (b) => b.visible && !b.pocketed && Number.isFinite(b.x) && Number.isFinite(b.y)
  );
  const gap = BALL_RADIUS * 2.15;

  const candidates = region === 'kitchen'
    ? kitchenCandidates()
    : anywhereCandidates();

  const free = (x, y) => live.every(
    (b) => Math.hypot(b.x - x, b.y - y) >= gap - 0.5
  );

  const spot = candidates.find((c) => free(c.x, c.y));
  if (!spot) {
    return { ok: false, errors: [`bih-no-free-position-${region}`] };
  }

  return {
    ok: true,
    cueBall: normalizeCue({
      ...(table.cueBall || {}),
      x: spot.x,
      y: spot.y,
      vx: 0,
      vy: 0,
      visible: true,
      isMoving: false,
      pocketed: false,
      ballInHand: true,
      region,
      /** Foul restore is a legal committed pose (approved 4F.1 free-position search). */
      placementCommitted: true
    })
  };
}

function isFootSpotFree(balls, excludeId) {
  const gap = BALL_RADIUS * 2.15;
  return (balls || [])
    .filter((b) => b.id !== excludeId && b.visible && !b.pocketed
      && Number.isFinite(b.x) && Number.isFinite(b.y))
    .every((b) => Math.hypot(b.x - FOOT_SPOT_X, b.y - FOOT_SPOT_Y) >= gap - 0.5);
}

function findSpotOverlap(balls, spotIds) {
  const set = new Set(spotIds);
  const gap = BALL_RADIUS * 2.15;
  const live = (balls || []).filter(
    (b) => b.visible && !b.pocketed && Number.isFinite(b.x) && Number.isFinite(b.y)
  );
  for (const id of spotIds) {
    const ball = live.find((b) => b.id === id);
    if (!ball) continue;
    const hit = live.find(
      (other) => other.id !== id
        && Math.hypot(other.x - ball.x, other.y - ball.y) < gap - 0.5
    );
    if (hit) return { id, otherId: hit.id };
  }
  // Also ensure spotted balls were made visible
  for (const id of set) {
    const ball = (balls || []).find((b) => b.id === id);
    if (ball && (ball.pocketed || !ball.visible)) {
      return { id, otherId: null };
    }
  }
  return null;
}

function kitchenCandidates() {
  const midY = (KITCHEN_TOP + KITCHEN_BOTTOM) / 2;
  const midX = (KITCHEN_LEFT + KITCHEN_RIGHT) / 2;
  const out = [{ x: midX, y: midY }];
  for (let i = 0; i < 8; i += 1) {
    out.push({
      x: midX - i * BALL_RADIUS * 1.1,
      y: midY + ((i % 2) * 2 - 1) * BALL_RADIUS * 1.2
    });
  }
  return out;
}

function anywhereCandidates() {
  return [
    { x: FOOT_SPOT_X * 0.45, y: FOOT_SPOT_Y },
    { x: FOOT_SPOT_X * 0.35, y: FOOT_SPOT_Y },
    { x: FOOT_SPOT_X * 0.55, y: FOOT_SPOT_Y },
    ...kitchenCandidates()
  ];
}
