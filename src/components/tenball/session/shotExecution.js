/**
 * Phase 4B — physical shot execution using the existing engine only.
 * Incremental stepping and run-until-rest share simulateFrame.
 */
import {
  PHYSICS_ENGINE_VERSION,
  LIVE_SUBSTEPS,
  simulateFrame,
  applyStrike,
  hashTableState
} from '../engine/poolPhysics.js';
import { createPhysicalShotResult } from '../rules/contracts.js';
import { structuredCloneSafe } from './contracts.js';
import {
  workingCopies,
  assertFiniteTable,
  clonePhysicalTable,
  normalizeBall,
  normalizeCue
} from './physicalTable.js';

export const DEFAULT_MAX_FRAMES = 20000;
export const SHOT_EXECUTION_VERSION = '4b.1';

/**
 * @param {object} args
 * @param {object} args.table authoritative table
 * @param {object} args.strike resolved strike
 * @param {object} args.preShotContext
 * @param {string} args.shotId
 */
export function createInFlightShot({ table, strike, preShotContext, shotId }) {
  const finite = assertFiniteTable(table.cueBall, table.balls);
  if (!finite.ok) {
    return { ok: false, errors: finite.errors };
  }
  if (![strike.vx, strike.vy].every(Number.isFinite)) {
    return { ok: false, errors: ['strike-velocity-not-finite'] };
  }

  const { cueBall, balls } = workingCopies(table);
  // Stroke has begun — never carry BIH/placement flags into physics or settle.
  delete cueBall.ballInHand;
  delete cueBall.region;
  delete cueBall.placementCommitted;
  // Mark pocketed-before-shot for rules sensors.
  for (const b of balls) {
    b.wasPocketedBeforeShot = Boolean(b.pocketed);
  }
  applyStrike(cueBall, {
    vx: strike.vx,
    vy: strike.vy,
    spinX: strike.spinX || 0,
    spinY: strike.spinY || 0,
    spinFollow: strike.spinFollow || 0,
    spinSide: strike.spinSide || 0
  });

  return {
    ok: true,
    flight: {
      shotId,
      shotExecutionVersion: SHOT_EXECUTION_VERSION,
      physicsEngineVersion: PHYSICS_ENGINE_VERSION,
      subSteps: LIVE_SUBSTEPS,
      strike: structuredCloneSafe(strike),
      preShotContext: structuredCloneSafe(preShotContext),
      cueBall,
      balls,
      frameIndex: 0,
      contactMade: false,
      firstContactDetected: false,
      firstBallHit: null,
      railContact: false,
      cueRailBeforeContact: false,
      events: [],
      objectCushionIds: new Set(),
      pocketedThisShot: [],
      completed: false,
      completionEmitted: false,
      timedOut: false,
      maxFrames: DEFAULT_MAX_FRAMES
    }
  };
}

/**
 * One authoritative frame (= LIVE_SUBSTEPS) — same path as headless loop.
 * @param {object} flight
 */
export function stepFlightFrame(flight) {
  if (flight.completed) {
    return { ok: false, reason: 'already-completed', flight };
  }
  if (flight.frameIndex >= flight.maxFrames) {
    flight.timedOut = true;
    flight.completed = true;
    return { ok: false, reason: 'step-limit', flight };
  }

  const finite = assertFiniteTable(flight.cueBall, flight.balls);
  if (!finite.ok) {
    flight.completed = true;
    return { ok: false, reason: 'invalid-physical-state', errors: finite.errors, flight };
  }

  const result = simulateFrame(flight.cueBall, flight.balls, {
    subSteps: flight.subSteps,
    contactMade: flight.contactMade,
    firstContactDetected: flight.firstContactDetected,
    firstBallHit: flight.firstBallHit,
    railContact: flight.railContact,
    cueRailBeforeContact: flight.cueRailBeforeContact
  });

  flight.contactMade = result.contactMade;
  flight.firstContactDetected = result.firstContactDetected;
  flight.firstBallHit = result.firstBallHit;
  flight.railContact = result.railContact;
  flight.cueRailBeforeContact = result.cueRailBeforeContact;
  flight.events.push(...result.events);
  for (const ev of result.events) {
    if (ev.type === 'object-cushion' && ev.ballId != null && ev.ballId !== 'cue') {
      flight.objectCushionIds.add(ev.ballId);
    }
  }
  for (const id of result.pocketedIds || []) {
    if (!flight.pocketedThisShot.includes(id)) flight.pocketedThisShot.push(id);
  }
  flight.frameIndex += 1;

  if (result.allStopped) {
    flight.completed = true;
    flight.timedOut = false;
  } else if (flight.frameIndex >= flight.maxFrames) {
    flight.completed = true;
    flight.timedOut = true;
    return { ok: false, reason: 'step-limit', flight };
  }

  return { ok: true, allStopped: result.allStopped, flight };
}

/**
 * Headless run-until-rest via repeated stepFlightFrame (same mechanism).
 * @param {object} flight
 * @param {object} [opts]
 */
export function runFlightUntilRest(flight, opts = {}) {
  if (opts.maxFrames != null) flight.maxFrames = opts.maxFrames;
  while (!flight.completed) {
    const stepped = stepFlightFrame(flight);
    if (!stepped.ok && stepped.reason !== 'already-completed') {
      return stepped;
    }
    if (stepped.allStopped) break;
  }
  if (flight.timedOut) {
    return { ok: false, reason: 'step-limit', flight };
  }
  return { ok: true, flight };
}

/**
 * Build PhysicalShotResult + table snapshot after successful completion.
 * Exactly-once: sets completionEmitted.
 */
export function finalizeFlightResult(flight) {
  if (!flight.completed || flight.timedOut) {
    return { ok: false, errors: ['flight-not-successfully-completed'] };
  }
  if (flight.completionEmitted) {
    return { ok: false, errors: ['duplicate-physical-completion'] };
  }
  flight.completionEmitted = true;

  const pocketed = [];
  for (const b of flight.balls) {
    if (b.pocketed && !b.wasPocketedBeforeShot) {
      pocketed.push({ id: b.id, pocketId: b.pocketedPocket || null });
    }
  }

  const cueRailAfterContact = flight.events.some(
    (e) => e.type === 'cushion' && (e.ballId === 'cue' || e.ballId === 'cueball')
  );

  const physical = createPhysicalShotResult({
    physicsEngineVersion: flight.physicsEngineVersion || PHYSICS_ENGINE_VERSION,
    subSteps: flight.subSteps,
    frames: flight.frameIndex,
    cueScratched: !flight.cueBall.visible,
    pocketed,
    firstBallHitId: flight.firstBallHit,
    contactMade: flight.contactMade,
    railAfterContact: flight.railContact,
    objectCushionIds: [...flight.objectCushionIds],
    cueCushionBeforeContact: flight.cueRailBeforeContact,
    cueRailAfterContact,
    events: flight.events.map((e) => structuredCloneSafe(e)),
    table: {
      cueBall: normalizeCue(flight.cueBall),
      balls: flight.balls.map((b) => normalizeBall(b))
    }
  });

  const nextTable = {
    physicsEngineVersion: flight.physicsEngineVersion || PHYSICS_ENGINE_VERSION,
    tableRackGeneration: flight.preShotContext?.tableRackGeneration ?? 0,
    completeBallList: true,
    cueBall: normalizeCue(flight.cueBall),
    balls: flight.balls.map((b) => normalizeBall(b))
  };

  return {
    ok: true,
    shotId: flight.shotId,
    physical,
    nextTable,
    tableHash: hashTableState(flight.cueBall, flight.balls),
    frames: flight.frameIndex,
    preShotContext: structuredCloneSafe(flight.preShotContext)
  };
}

export function buildSimulationFault(flight, reason, extra = {}) {
  return {
    kind: 'simulation-fault',
    reason,
    shotId: flight?.shotId ?? null,
    frames: flight?.frameIndex ?? 0,
    maxFrames: flight?.maxFrames ?? DEFAULT_MAX_FRAMES,
    physicsEngineVersion: PHYSICS_ENGINE_VERSION,
    strike: flight?.strike ? structuredCloneSafe(flight.strike) : null,
    preShotContext: flight?.preShotContext
      ? structuredCloneSafe(flight.preShotContext)
      : null,
    tableHashBefore: flight?.preShotContext?.tableHash ?? null,
    eventsSample: (flight?.events || []).slice(0, 50),
    ...extra
  };
}

export function capturePreShotContext({
  shotId,
  rules,
  intent,
  table,
  strike
}) {
  return {
    shotId,
    capturedAt: Date.now(),
    rulesPhase: rules?.phase ?? null,
    shooter: rules?.shooter ?? null,
    rulesStateVersion: rules?.stateVersion ?? null,
    disciplineId: rules?.disciplineId ?? null,
    /** Full immutable rules clone for settlement + simulation recovery */
    rulesSnapshot: structuredCloneSafe(rules),
    intent: structuredCloneSafe(intent),
    strike: structuredCloneSafe(strike),
    tableRackGeneration: table?.tableRackGeneration ?? 0,
    tableHash: (() => {
      const w = workingCopies(table);
      return hashTableState(w.cueBall, w.balls);
    })(),
    table: clonePhysicalTable(table)
  };
}

/**
 * Phase 5 — reproduce physical outcome from recorded table + resolved strike.
 * Does not re-run timing meter, AI planner, or shot policy RNG.
 * @param {object} args
 * @param {object} args.table  pre-shot physical table
 * @param {object} args.strike resolved strike (vx/vy/spins)
 * @returns {{ ok: true, tableHashBefore: string, tableHashAfter: string, frames: number, table: object }
 *   | { ok: false, errors: string[] }}
 */
export function reproducePhysicalShot({ table, strike }) {
  const before = workingCopies(table);
  const tableHashBefore = hashTableState(before.cueBall, before.balls);
  const started = createInFlightShot({
    table: clonePhysicalTable(table),
    strike,
    preShotContext: { tableHash: tableHashBefore },
    shotId: 'repro'
  });
  if (!started.ok) return { ok: false, errors: started.errors || ['repro-start-failed'] };
  const ran = runFlightUntilRest(started.flight);
  if (!ran.ok) {
    return { ok: false, errors: [ran.reason || 'repro-flight-failed'], fault: ran.fault };
  }
  const finalized = finalizeFlightResult(started.flight);
  return {
    ok: true,
    tableHashBefore,
    tableHashAfter: finalized.tableHash,
    frames: finalized.frames,
    table: {
      cueBall: normalizeCue(started.flight.cueBall),
      balls: (started.flight.balls || []).map((b) => normalizeBall(b)),
      tableRackGeneration: table?.tableRackGeneration ?? 0,
      completeBallList: true,
      physicsEngineVersion: PHYSICS_ENGINE_VERSION
    },
    strike: structuredCloneSafe(strike)
  };
}
