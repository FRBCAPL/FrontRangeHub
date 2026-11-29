/**
 * Game session factory — Phase 4A/4B.
 * Browser-independent. Does not replace React production settle path.
 */
import { getDisciplineRules, planAuthorizedDecision, assertSerializable } from '../rules/index.js';
import {
  SESSION_CONTRACT_VERSION,
  SESSION_LIFECYCLE,
  COMMAND_TYPES,
  SESSION_EVENT_TYPES,
  REJECT_REASONS,
  immutableClone,
  structuredCloneSafe
} from './contracts.js';
import { createEventBus } from './events.js';
import { validateCommandEnvelope, authorizeCommand } from './authorize.js';
import {
  validateShotIntent,
  resolveStrikeFromIntent,
  describeShotPolicyBoundary,
  TEMPORARY_POLICY_PROFILE
} from './shotPolicyBoundary.js';
import {
  prepareSettlementProposal,
  describeSettleBoundary
} from './settleBoundary.js';
import {
  createInitialPhysicalTable,
  clonePhysicalTable,
  normalizeCue
} from './physicalTable.js';
import {
  createInFlightShot,
  stepFlightFrame,
  runFlightUntilRest,
  finalizeFlightResult,
  buildSimulationFault,
  capturePreShotContext
} from './shotExecution.js';

const SHIPPING = new Set(['nineball', 'tenball', 'eightball', 'onepocket']);

/**
 * @param {object} config
 */
export function createGameSession(config = {}) {
  const discipline = config.discipline;
  if (!SHIPPING.has(discipline)) {
    throw new Error(`Unsupported discipline for Phase 4: ${discipline}`);
  }
  const rulesMod = getDisciplineRules(discipline);
  const players = normalizePlayers(config.players);
  const bus = createEventBus();
  const seenCommandIds = new Set();
  let shotSeq = 0;

  const auth = {
    sessionId: config.sessionId || `sess_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    contractVersion: SESSION_CONTRACT_VERSION,
    lifecycle: SESSION_LIFECYCLE.READY,
    stateVersion: 0,
    discipline,
    players,
    systemActorIds: config.systemActorIds || ['system', 'host', 'test-harness'],
    matchFormat: structuredCloneSafe(config.matchFormat || { type: 'single' }),
    match: {
      gameIndex: 0,
      rackIndex: 0,
      wins: { 1: 0, 2: 0 },
      complete: false
    },
    table: { balls: [], cueBall: null, tableRackGeneration: 0 },
    rules: null,
    pendingShotIntent: null,
    activeFlight: null,
    lastPhysicalResult: null,
    settlementHandoff: null,
    lastSettlementFault: null,
    lastSimulationFault: null,
    tableBeforeShot: null,
    boundaries: {
      shotPolicy: describeShotPolicyBoundary(),
      settle: describeSettleBoundary()
    },
    policyProfile: config.policyProfile || TEMPORARY_POLICY_PROFILE
  };

  bus.emit(SESSION_EVENT_TYPES.SESSION_CREATED, {
    sessionId: auth.sessionId,
    discipline
  });

  function getSnapshot() {
    const snap = {
      sessionId: auth.sessionId,
      contractVersion: auth.contractVersion,
      lifecycle: auth.lifecycle,
      stateVersion: auth.stateVersion,
      discipline: auth.discipline,
      players: auth.players,
      matchFormat: auth.matchFormat,
      match: auth.match,
      units: {
        match: auth.match.gameIndex,
        game: auth.match.gameIndex,
        tableRackGeneration: auth.table.tableRackGeneration
      },
      table: auth.table,
      rules: auth.rules,
      pendingShotIntent: auth.pendingShotIntent,
      pendingDecision: auth.rules?.pendingDecision ?? null,
      activeShotId: auth.activeFlight?.shotId ?? null,
      shotInFlight: auth.lifecycle === SESSION_LIFECYCLE.SHOT_IN_FLIGHT,
      lastPhysicalResult: auth.lastPhysicalResult
        ? {
          shotId: auth.lastPhysicalResult.shotId,
          frames: auth.lastPhysicalResult.frames,
          tableHash: auth.lastPhysicalResult.tableHash,
          physical: auth.lastPhysicalResult.physical,
          preShotContext: auth.lastPhysicalResult.preShotContext
        }
        : null,
      settlementHandoff: auth.settlementHandoff,
      lastSettlementFault: auth.lastSettlementFault,
      lastSimulationFault: auth.lastSimulationFault,
      boundaries: auth.boundaries,
      policyProfile: auth.policyProfile
    };
    assertSerializable(snap, 'session-snapshot');
    return immutableClone(snap);
  }

  function dispatch(command, trustedContext) {
    const schema = validateCommandEnvelope(command);
    if (!schema.ok) {
      return rejectResult(schema.reason, schema.errors, command);
    }
    const normalized = schema.command;
    const authz = authorizeCommand({
      command: normalized,
      context: trustedContext,
      sessionState: auth,
      seenCommandIds
    });
    if (!authz.ok) {
      return rejectResult(authz.reason, authz.errors, normalized);
    }

    seenCommandIds.add(normalized.commandId);

    try {
      const applied = applyAuthorized(normalized);
      if (!applied.ok) {
        bus.emit(SESSION_EVENT_TYPES.COMMAND_REJECTED, {
          commandId: normalized.commandId,
          type: normalized.type,
          reason: applied.reason,
          errors: applied.errors
        });
        return {
          ok: false,
          reason: applied.reason,
          errors: applied.errors,
          stateVersion: auth.stateVersion,
          snapshot: getSnapshot()
        };
      }

      bus.emit(SESSION_EVENT_TYPES.COMMAND_ACCEPTED, {
        commandId: normalized.commandId,
        type: normalized.type,
        actorId: trustedContext.actorId,
        stateVersion: auth.stateVersion
      });
      return {
        ok: true,
        stateVersion: auth.stateVersion,
        snapshot: getSnapshot(),
        events: applied.events || []
      };
    } catch (err) {
      return rejectResult(
        REJECT_REASONS.INVALID_SCHEMA,
        [String(err?.message || err)],
        normalized
      );
    }
  }

  function rejectResult(reason, errors, command) {
    bus.emit(SESSION_EVENT_TYPES.COMMAND_REJECTED, {
      commandId: command?.commandId ?? null,
      type: command?.type ?? null,
      reason,
      errors: errors || []
    });
    return {
      ok: false,
      reason,
      errors: errors || [],
      stateVersion: auth.stateVersion,
      snapshot: getSnapshot()
    };
  }

  function bumpVersion() {
    auth.stateVersion += 1;
  }

  function setLifecycle(next) {
    if (auth.lifecycle === next) return;
    const prev = auth.lifecycle;
    auth.lifecycle = next;
    bus.emit(SESSION_EVENT_TYPES.LIFECYCLE_CHANGED, { from: prev, to: next });
  }

  function applyAuthorized(command) {
    switch (command.type) {
      case COMMAND_TYPES.START_MATCH:
        return startMatch(command.payload);
      case COMMAND_TYPES.START_GAME:
        return startGame(command.payload);
      case COMMAND_TYPES.START_TABLE_RACK:
        return startTableRack({ resetScores: false, ...command.payload });
      case COMMAND_TYPES.RESTART_TABLE_RACK:
        return startTableRack({
          resetScores: Boolean(command.payload?.resetScores),
          ...command.payload
        });
      case COMMAND_TYPES.SUBMIT_SHOT_INTENT:
        return submitShotIntent(command.payload);
      case COMMAND_TYPES.BEGIN_SHOT:
        return beginShot(command.payload);
      case COMMAND_TYPES.PLACE_CUE:
        return placeCue(command.payload);
      case COMMAND_TYPES.SET_CALL:
        return setCall(command.payload);
      case COMMAND_TYPES.RESOLVE_DECISION:
        return resolveDecision(command.payload);
      case COMMAND_TYPES.ACK_SIMULATION_FAULT:
        return ackSimulationFault();
      case COMMAND_TYPES.CLEAR_SETTLEMENT_HANDOFF:
        return clearSettlementHandoff();
      case COMMAND_TYPES.END_SESSION:
        return endSession();
      default:
        return {
          ok: false,
          reason: REJECT_REASONS.UNKNOWN_COMMAND,
          errors: [command.type]
        };
    }
  }

  function startMatch(payload = {}) {
    if (payload.players) {
      auth.players = normalizePlayers(payload.players);
    }
    auth.match = {
      gameIndex: 0,
      rackIndex: 0,
      wins: { 1: 0, 2: 0 },
      complete: false
    };
    auth.lastSettlementFault = null;
    auth.lastSimulationFault = null;
    const game = startGame({ breakerSeat: payload.breakerSeat ?? 1 });
    if (!game.ok) return game;
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, { kind: 'start-match' });
    return { ok: true, events: ['start-match'] };
  }

  function startGame(payload = {}) {
    auth.match.gameIndex += auth.rules ? 1 : 0;
    auth.match.rackIndex = 0;
    return startTableRack({
      resetScores: true,
      breakerSeat: payload.breakerSeat ?? 1,
      newGame: true
    });
  }

  function startTableRack({
    resetScores = false,
    breakerSeat = 1,
    newGame = false
  } = {}) {
    const priorScores = auth.rules?.scores;
    const nextGen = (auth.table?.tableRackGeneration || 0) + 1;
    auth.rules = rulesMod.createInitialState({
      phase: 'break',
      shooter: breakerSeat,
      scores: resetScores || !priorScores
        ? { 1: 0, 2: 0 }
        : structuredCloneSafe(priorScores)
    });
    auth.table = createInitialPhysicalTable(discipline, {
      tableRackGeneration: nextGen
    });
    auth.pendingShotIntent = null;
    auth.activeFlight = null;
    auth.lastPhysicalResult = null;
    auth.settlementHandoff = null;
    auth.lastSettlementFault = null;
    auth.lastSimulationFault = null;
    auth.tableBeforeShot = null;
    if (newGame) auth.match.rackIndex = 1;
    else if (auth.match.rackIndex === 0) auth.match.rackIndex = 1;
    else auth.match.rackIndex += 1;

    bumpVersion();
    setLifecycle(SESSION_LIFECYCLE.RACK_ACTIVE);
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, {
      kind: 'table-rack',
      tableRackGeneration: auth.table.tableRackGeneration,
      resetScores: Boolean(resetScores),
      ballCount: auth.table.balls.length
    });
    return { ok: true, events: ['table-rack'] };
  }

  function submitShotIntent(payload) {
    const checked = validateShotIntent(payload?.intent || payload);
    if (!checked.ok) {
      return {
        ok: false,
        reason: REJECT_REASONS.INVALID_SCHEMA,
        errors: checked.errors
      };
    }
    auth.pendingShotIntent = checked.intent;
    if (checked.intent.call) {
      auth.rules = {
        ...auth.rules,
        call: { ...checked.intent.call }
      };
    }
    bumpVersion();
    setLifecycle(SESSION_LIFECYCLE.INTENT_ACCEPTED);
    bus.emit(SESSION_EVENT_TYPES.SHOT_INTENT_RECORDED, {
      intent: structuredCloneSafe(checked.intent)
    });
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, { kind: 'shot-intent' });
    return { ok: true, events: ['shot-intent'] };
  }

  function beginShot() {
    if (!auth.pendingShotIntent) {
      return {
        ok: false,
        reason: REJECT_REASONS.NO_SHOT_INTENT,
        errors: ['missing-intent']
      };
    }
    if (auth.activeFlight && !auth.activeFlight.completed) {
      return {
        ok: false,
        reason: REJECT_REASONS.OVERLAPPING_SHOT,
        errors: ['flight-already-active']
      };
    }

    const resolved = resolveStrikeFromIntent(auth.pendingShotIntent, {
      profile: auth.policyProfile
    });
    if (!resolved.ok) {
      return {
        ok: false,
        reason: REJECT_REASONS.INVALID_SCHEMA,
        errors: resolved.errors
      };
    }

    shotSeq += 1;
    const shotId = `${auth.sessionId}_shot_${shotSeq}`;
    auth.tableBeforeShot = clonePhysicalTable(auth.table);
    const preShotContext = capturePreShotContext({
      shotId,
      rules: auth.rules,
      intent: auth.pendingShotIntent,
      table: auth.table,
      strike: resolved.strike
    });

    const started = createInFlightShot({
      table: auth.table,
      strike: resolved.strike,
      preShotContext,
      shotId
    });
    if (!started.ok) {
      return {
        ok: false,
        reason: REJECT_REASONS.INVALID_SCHEMA,
        errors: started.errors
      };
    }

    auth.activeFlight = started.flight;
    auth.lastPhysicalResult = null;
    auth.settlementHandoff = null;
    bumpVersion();
    setLifecycle(SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
    bus.emit(SESSION_EVENT_TYPES.SHOT_BEGAN, {
      shotId,
      policyProfile: auth.policyProfile,
      temporaryPolicy: true
    });
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, { kind: 'shot-began', shotId });
    return { ok: true, events: ['shot-began'], shotId };
  }

  function placeCue(payload) {
    const x = payload?.x;
    const y = payload?.y;
    if (typeof x !== 'number' || typeof y !== 'number'
      || !Number.isFinite(x) || !Number.isFinite(y)) {
      return {
        ok: false,
        reason: REJECT_REASONS.INVALID_SCHEMA,
        errors: ['place-cue-requires-finite-x-y']
      };
    }
    auth.table = {
      ...auth.table,
      cueBall: normalizeCue({
        ...(auth.table.cueBall || {}),
        x,
        y,
        vx: 0,
        vy: 0,
        visible: true,
        isMoving: false
      })
    };
    bumpVersion();
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, { kind: 'place-cue' });
    return { ok: true, events: ['place-cue'] };
  }

  function setCall(payload) {
    auth.rules = {
      ...auth.rules,
      call: {
        ballId: payload?.ballId ?? null,
        pocketId: payload?.pocketId ?? null
      }
    };
    bumpVersion();
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, { kind: 'set-call' });
    return { ok: true, events: ['set-call'] };
  }

  function resolveDecision(payload) {
    const pending = auth.rules?.pendingDecision;
    if (!pending) {
      return {
        ok: false,
        reason: REJECT_REASONS.NO_PENDING_DECISION,
        errors: ['no-pending-decision']
      };
    }
    const plan = planAuthorizedDecision(
      auth.rules,
      {
        type: 'resolveDecision',
        decisionId: payload?.decisionId ?? pending.id,
        actorId: pending.toPlayer,
        option: payload?.option,
        expectedStateVersion: auth.rules.stateVersion
      },
      (decision) => rulesMod.applyDecision(auth.rules, {
        ...decision,
        payload: { ...(pending.payload || {}), ...(payload || {}) }
      })
    );
    if (!plan.ok) {
      return {
        ok: false,
        reason: REJECT_REASONS.DECISION_MISMATCH,
        errors: plan.errors || ['decision-apply-failed']
      };
    }
    auth.rules = plan.nextRulesState;
    bumpVersion();
    if (auth.rules.pendingDecision) {
      setLifecycle(SESSION_LIFECYCLE.AWAITING_DECISION);
    } else {
      setLifecycle(SESSION_LIFECYCLE.RACK_ACTIVE);
    }
    bus.emit(SESSION_EVENT_TYPES.DECISION_RESOLVED, {
      option: payload?.option ?? null
    });
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, { kind: 'decision' });
    return { ok: true, events: ['decision-resolved'] };
  }

  function ackSimulationFault() {
    if (auth.tableBeforeShot) {
      auth.table = clonePhysicalTable(auth.tableBeforeShot);
    }
    auth.activeFlight = null;
    auth.pendingShotIntent = null;
    auth.lastSimulationFault = null;
    auth.tableBeforeShot = null;
    bumpVersion();
    setLifecycle(SESSION_LIFECYCLE.RACK_ACTIVE);
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, { kind: 'ack-simulation-fault' });
    return { ok: true, events: ['ack-simulation-fault'] };
  }

  function clearSettlementHandoff() {
    auth.settlementHandoff = null;
    auth.tableBeforeShot = null;
    bumpVersion();
    setLifecycle(SESSION_LIFECYCLE.RACK_ACTIVE);
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, { kind: 'clear-settlement-handoff' });
    return { ok: true, events: ['clear-settlement-handoff'] };
  }

  function endSession() {
    bumpVersion();
    setLifecycle(SESSION_LIFECYCLE.CLOSED);
    bus.emit(SESSION_EVENT_TYPES.SESSION_CLOSED, {});
    return { ok: true, events: ['session-closed'] };
  }

  function enterSimulationFault(flight, reason, extra) {
    const fault = buildSimulationFault(flight, reason, extra);
    auth.lastSimulationFault = fault;
    auth.activeFlight = null;
    bumpVersion();
    setLifecycle(SESSION_LIFECYCLE.SIMULATION_FAULT);
    bus.emit(SESSION_EVENT_TYPES.SIMULATION_FAULT, {
      reason,
      shotId: fault.shotId,
      frames: fault.frames
    });
    return { ok: false, reason, fault, snapshot: getSnapshot() };
  }

  function completeFlightSuccess(flight) {
    const finalized = finalizeFlightResult(flight);
    if (!finalized.ok) {
      return enterSimulationFault(flight, 'finalize-failed', {
        errors: finalized.errors
      });
    }
    auth.table = finalized.nextTable;
    auth.lastPhysicalResult = {
      shotId: finalized.shotId,
      physical: finalized.physical,
      frames: finalized.frames,
      tableHash: finalized.tableHash,
      preShotContext: finalized.preShotContext
    };
    auth.settlementHandoff = {
      ready: true,
      phase: 'awaiting-4c-settlement',
      shotId: finalized.shotId,
      physical: finalized.physical,
      preShotContext: finalized.preShotContext,
      note: 'Phase 4B does not apply rules settlement — handoff only'
    };
    auth.activeFlight = null;
    auth.pendingShotIntent = null;
    bumpVersion();
    setLifecycle(SESSION_LIFECYCLE.AWAITING_SETTLEMENT);
    bus.emit(SESSION_EVENT_TYPES.PHYSICAL_SHOT_COMPLETED, {
      shotId: finalized.shotId,
      frames: finalized.frames,
      cueScratched: finalized.physical.cueScratched,
      pocketedCount: finalized.physical.pocketed.length
    });
    bus.emit(SESSION_EVENT_TYPES.SETTLEMENT_HANDOFF_READY, {
      shotId: finalized.shotId
    });
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, {
      kind: 'physical-complete',
      shotId: finalized.shotId
    });
    return {
      ok: true,
      shotId: finalized.shotId,
      physical: finalized.physical,
      snapshot: getSnapshot()
    };
  }

  /**
   * Incremental physics step (same simulateFrame path as headless).
   * Scheduling API — not a networked player command.
   */
  function stepPhysicsFrame() {
    if (auth.lifecycle !== SESSION_LIFECYCLE.SHOT_IN_FLIGHT || !auth.activeFlight) {
      return {
        ok: false,
        reason: REJECT_REASONS.INVALID_LIFECYCLE,
        errors: ['no-active-flight']
      };
    }
    const stepped = stepFlightFrame(auth.activeFlight);
    if (!stepped.ok) {
      return enterSimulationFault(
        auth.activeFlight,
        stepped.reason,
        { errors: stepped.errors || [] }
      );
    }
    bus.emit(SESSION_EVENT_TYPES.PHYSICS_STEPPED, {
      shotId: auth.activeFlight.shotId,
      frameIndex: auth.activeFlight.frameIndex
    });
    if (stepped.allStopped) {
      return completeFlightSuccess(auth.activeFlight);
    }
    return {
      ok: true,
      allStopped: false,
      frameIndex: auth.activeFlight.frameIndex,
      snapshot: getSnapshot()
    };
  }

  /**
   * Headless run-until-rest via repeated stepFlightFrame.
   */
  function runPhysicsUntilRest(opts = {}) {
    if (auth.lifecycle !== SESSION_LIFECYCLE.SHOT_IN_FLIGHT || !auth.activeFlight) {
      return {
        ok: false,
        reason: REJECT_REASONS.INVALID_LIFECYCLE,
        errors: ['no-active-flight']
      };
    }
    const t0 = performance.now();
    const ran = runFlightUntilRest(auth.activeFlight, opts);
    const elapsedMs = performance.now() - t0;
    if (!ran.ok) {
      return enterSimulationFault(auth.activeFlight, ran.reason, {
        elapsedMs
      });
    }
    const done = completeFlightSuccess(auth.activeFlight);
    if (done.ok) {
      done.elapsedMs = elapsedMs;
      done.frames = done.snapshot?.lastPhysicalResult?.frames;
    }
    return done;
  }

  function commitSettlementProposal(proposal) {
    if (!proposal || !proposal.nextRulesState) {
      throw new Error('commitSettlementProposal requires proposal');
    }
    auth.rules = structuredCloneSafe(proposal.nextRulesState);
    if (proposal.tablePatch?.rerack) {
      auth.table.tableRackGeneration += 1;
    }
    if (proposal.tablePatch?.cuePlacement) {
      auth.table.cueBall = normalizeCue({
        ...(auth.table.cueBall || {}),
        visible: true,
        ballInHand: true,
        region: proposal.tablePatch.cuePlacement.region
      });
    }
    auth.pendingShotIntent = null;
    auth.settlementHandoff = null;
    auth.lastSettlementFault = null;
    bumpVersion();
    if (auth.rules.pendingDecision) {
      setLifecycle(SESSION_LIFECYCLE.AWAITING_DECISION);
      bus.emit(SESSION_EVENT_TYPES.DECISION_REQUIRED, {
        decision: structuredCloneSafe(auth.rules.pendingDecision)
      });
    } else {
      setLifecycle(SESSION_LIFECYCLE.RACK_ACTIVE);
    }
    bus.emit(SESSION_EVENT_TYPES.RULES_EVALUATED, {
      outcomeTypes: (proposal.outcomes || []).map((o) => o.type)
    });
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, { kind: 'settlement' });
    return getSnapshot();
  }

  function lockSettlementFault(diagnostic) {
    auth.lastSettlementFault = structuredCloneSafe(diagnostic);
    setLifecycle(SESSION_LIFECYCLE.SETTLEMENT_FAULT);
    bumpVersion();
    bus.emit(SESSION_EVENT_TYPES.SETTLEMENT_FAULT, {
      errors: diagnostic?.errors || []
    });
    return getSnapshot();
  }

  return {
    dispatch,
    getSnapshot,
    subscribe: bus.subscribe,
    /** Physics scheduling (server/local) — not player command envelopes */
    stepPhysicsFrame,
    runPhysicsUntilRest,
    getSettlementHandoff: () => (
      auth.settlementHandoff ? immutableClone(auth.settlementHandoff) : null
    ),
    _internal: {
      prepareSettlementProposal: (args) => prepareSettlementProposal(args),
      commitSettlementProposal,
      lockSettlementFault,
      getAuthRules: () => structuredCloneSafe(auth.rules),
      getEventLog: () => bus.drainOrdered(),
      readForAi: () => getSnapshot(),
      getActiveFlight: () => (auth.activeFlight
        ? { shotId: auth.activeFlight.shotId, frameIndex: auth.activeFlight.frameIndex }
        : null)
    }
  };
}

function normalizePlayers(players) {
  const list = Array.isArray(players) && players.length
    ? players
    : [{ id: 'player1', seat: 1 }, { id: 'player2', seat: 2 }];
  return list.map((p, i) => ({
    id: p.id,
    seat: p.seat != null ? Number(p.seat) : (i + 1)
  }));
}
