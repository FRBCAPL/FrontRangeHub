/**
 * Phase 4B — authoritative physical table helpers (uses existing engine + racks).
 */
import { createRack } from '../gameRules.js';
import {
  PHYSICS_ENGINE_VERSION,
  cloneBall,
  hashTableState
} from '../engine/poolPhysics.js';
import { structuredCloneSafe } from './contracts.js';

/** Default break cue placement (matches shipping host kitchen default). */
export const DEFAULT_BREAK_CUE = Object.freeze({
  x: 100,
  y: 150,
  vx: 0,
  vy: 0,
  visible: true,
  isMoving: false,
  spinX: 0,
  spinY: 0,
  spinFollow: 0,
  spinSide: 0,
  rotation: 0
});

/**
 * @param {string} disciplineId
 * @param {object} [opts]
 */
export function createInitialPhysicalTable(disciplineId, opts = {}) {
  const balls = createRack(disciplineId, { random: opts.random }).map((b) => normalizeBall(b));
  const cueBall = normalizeCue({
    ...DEFAULT_BREAK_CUE,
    ...(opts.cueBall || {}),
    originalX: opts.cueBall?.x ?? DEFAULT_BREAK_CUE.x,
    originalY: opts.cueBall?.y ?? DEFAULT_BREAK_CUE.y
  });
  return {
    physicsEngineVersion: PHYSICS_ENGINE_VERSION,
    tableRackGeneration: opts.tableRackGeneration ?? 1,
    balls,
    cueBall,
    completeBallList: true
  };
}

export function normalizeBall(ball) {
  return {
    id: ball.id,
    x: Number(ball.x),
    y: Number(ball.y),
    vx: Number(ball.vx) || 0,
    vy: Number(ball.vy) || 0,
    visible: ball.visible !== false && !ball.pocketed,
    pocketed: Boolean(ball.pocketed),
    wasPocketedBeforeShot: Boolean(ball.wasPocketedBeforeShot),
    pocketedPocket: ball.pocketedPocket ?? null,
    isMoving: Boolean(ball.isMoving),
    spinX: Number(ball.spinX) || 0,
    spinY: Number(ball.spinY) || 0,
    spinFollow: Number(ball.spinFollow) || 0,
    spinSide: Number(ball.spinSide) || 0,
    rotation: Number(ball.rotation) || 0
  };
}

export function normalizeCue(cue) {
  const out = {
    x: Number(cue.x),
    y: Number(cue.y),
    vx: Number(cue.vx) || 0,
    vy: Number(cue.vy) || 0,
    visible: cue.visible !== false,
    isMoving: Boolean(cue.isMoving),
    spinX: Number(cue.spinX) || 0,
    spinY: Number(cue.spinY) || 0,
    spinFollow: Number(cue.spinFollow) || 0,
    spinSide: Number(cue.spinSide) || 0,
    rotation: Number(cue.rotation) || 0,
    originalX: cue.originalX ?? cue.x,
    originalY: cue.originalY ?? cue.y
  };
  // Placement metadata (not physics) — preserved across normalize/clone.
  if (cue.ballInHand) out.ballInHand = true;
  if (cue.region) out.region = cue.region;
  // Approved 4F.1: legal committed pose required before shoot while BIH.
  if (cue.placementCommitted) out.placementCommitted = true;
  return out;
}

/** Deep clone for authority / snapshots (no shared refs). */
export function clonePhysicalTable(table) {
  return {
    physicsEngineVersion: table.physicsEngineVersion || PHYSICS_ENGINE_VERSION,
    tableRackGeneration: table.tableRackGeneration || 0,
    completeBallList: Boolean(table.completeBallList),
    cueBall: normalizeCue(structuredCloneSafe(table.cueBall || DEFAULT_BREAK_CUE)),
    balls: (table.balls || []).map((b) => normalizeBall(structuredCloneSafe(b)))
  };
}

export function workingCopies(table) {
  const cueBall = cloneBall(normalizeCue(table.cueBall));
  const balls = (table.balls || []).map((b) => cloneBall(normalizeBall(b)));
  return { cueBall, balls };
}

/**
 * @param {object} cueBall
 * @param {object[]} balls
 * @returns {{ ok: true } | { ok: false, errors: string[] }}
 */
export function assertFiniteTable(cueBall, balls) {
  const errors = [];
  const check = (label, n) => {
    if (!Number.isFinite(n)) errors.push(`${label}-not-finite`);
  };
  check('cue.x', cueBall.x);
  check('cue.y', cueBall.y);
  check('cue.vx', cueBall.vx);
  check('cue.vy', cueBall.vy);
  for (const b of balls) {
    check(`ball-${b.id}.x`, b.x);
    check(`ball-${b.id}.y`, b.y);
    check(`ball-${b.id}.vx`, b.vx);
    check(`ball-${b.id}.vy`, b.vy);
  }
  return errors.length ? { ok: false, errors } : { ok: true };
}

export function tableHash(table) {
  const { cueBall, balls } = workingCopies(table);
  return hashTableState(cueBall, balls);
}

export { PHYSICS_ENGINE_VERSION };
