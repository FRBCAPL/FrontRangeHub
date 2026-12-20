/**
 * Game session factory — Phase 4A–4D.
 * Browser-independent. Does not replace React production settle path.
 */
import {
  getDisciplineRules,
  assertSerializable,
  planApplyOutcomes,
  requestChoosePocketDecision
} from '../rules/index.js';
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
  TEMPORARY_POLICY_PROFILE,
  SHIPPING_LOCAL_PROFILE,
  createShippingLocalPolicy
} from './shotPolicyBoundary.js';
import {
  prepareSettlementProposal,
  describeSettleBoundary
} from './settleBoundary.js';
import { prepareAtomicSettlement } from './settleShot.js';
import { prepareDecisionSettlement } from './decisionSettlement.js';
import { summarizeSettledShot } from './settledShotSummary.js';
import {
  createMatchState,
  createGameIdentity,
  normalizeMatchFormat,
  describeMatchFormat,
  evaluateMatchClinch,
  resolveNextBreakerSeat,
  snapshotMatchPublic
} from './matchLifecycle.js';
import {
  createInitialPhysicalTable,
  clonePhysicalTable,
  normalizeCue
} from './physicalTable.js';
import { validateCuePlacement } from './cuePlacementRules.js';
import { validateCall, validateCallForTable } from './calledShot.js';
import {
  createInFlightShot,
  stepFlightFrame,
  runFlightUntilRest,
  finalizeFlightResult,
  buildSimulationFault,
  capturePreShotContext
} from './shotExecution.js';
import {
  createSessionRngBundle,
  freshMatchSeed,
  describeReproducibilityTuple,
  SESSION_RNG_VERSION
} from './rng/sessionRng.js';

const SHIPPING = new Set(['nineball', 'tenball', 'eightball', 'onepocket', 'straightpool']);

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
  /** Exactly-once settlement: shotIds that have successfully committed */
  const settledShotIds = new Set();
  /** Exactly-once decision resolution */
  const resolvedDecisionIds = new Set();
  /** Exactly-once game-win accounting */
  const completedGameIds = new Set();
  /** Exactly-once match completion */
  const completedMatchIds = new Set();
  let shotSeq = 0;
  let matchSeq = 0;
  let settleGate = false;
  /** Exactly one animation stepper may advance physics for this session. */
  let animationOwnerId = null;
  let decisionGate = false;

  const restore = config.authorityRestore && typeof config.authorityRestore === 'object'
    ? config.authorityRestore
    : null;
  const replayMode = config.replayMode === true;
  const suppressAutosaveHooks = replayMode || config.suppressHistory === true;

  const sessionId = restore?.sessionId
    || config.sessionId
    || `sess_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const matchFormat = normalizeMatchFormat(restore?.matchFormat || config.matchFormat);
  const matchSeed = restore?.matchSeed != null
    ? restore.matchSeed
    : (config.matchSeed != null ? config.matchSeed : freshMatchSeed());
  const rngBundle = createSessionRngBundle(matchSeed, {
    drawCounts: restore?.rngDrawCounts || undefined
  });
  /** Explicit policyRandom overrides strike stream (tests); otherwise strike stream. */
  const strikeRandom = typeof config.policyRandom === 'function'
    ? config.policyRandom
    : rngBundle.streams.strike;

  /** Bounded in-memory authority history (Phase 6). */
  const authorityHistory = Array.isArray(config.initialHistory)
    ? config.initialHistory.slice()
    : (Array.isArray(restore?.history) ? restore.history.slice() : []);

  const auth = {
    sessionId,
    contractVersion: SESSION_CONTRACT_VERSION,
    lifecycle: SESSION_LIFECYCLE.READY,
    stateVersion: 0,
    discipline,
    players: restore?.players ? normalizePlayers(restore.players) : players,
    systemActorIds: config.systemActorIds || ['system', 'host', 'test-harness'],
    matchFormat,
    match: createMatchState({
      sessionId,
      matchSeq: 0,
      format: matchFormat,
      breakerSeat: 1
    }),
    matchSeed: rngBundle.matchSeed,
    rng: rngBundle,
    recoveryPolicy: {
      /**
       * Restrictive default (Phase 4E): false.
       * Local human adapter / createLocalPlaySession must opt in explicitly.
       * Competitive adapters must not inherit restart privileges by accident.
       */
      allowHostRestart: config.recoveryPolicy?.allowHostRestart === true
        || restore?.recoveryPolicy?.allowHostRestart === true,
      /** ACK fault never implies restart permission */
      ackGrantsRestart: false
    },
    table: { balls: [], cueBall: null, tableRackGeneration: 0 },
    rules: null,
    pendingShotIntent: null,
    activeFlight: null,
    lastPhysicalResult: null,
    settlementHandoff: null,
    lastSettlementFault: null,
    lastSimulationFault: null,
    lastDecisionTimings: null,
    tableBeforeShot: null,
    rulesBeforeShot: null,
    lastSettleTimings: null,
    boundaries: {
      shotPolicy: describeShotPolicyBoundary(),
      settle: describeSettleBoundary(),
      match: describeMatchFormat(matchFormat)
    },
    /**
     * Default remains local-deterministic for harness stability.
     * Production cutover (4F.3+) should pass policyProfile: 'shipping-local'.
     */
    policyProfile: restore?.policyProfile || config.policyProfile || TEMPORARY_POLICY_PROFILE,
    /** Trusted construction only — never from player commands (D5). Strike stream by default. */
    policyRandom: strikeRandom,
    shippingPolicy: null,
    lastResolvedStrike: null,
    replayMode
  };

  if (auth.policyProfile === SHIPPING_LOCAL_PROFILE || auth.policyProfile === 'shipping-local') {
    auth.shippingPolicy = createShippingLocalPolicy({
      random: auth.policyRandom,
      seedRef: `${rngBundle.matchSeed}:strike`
    });
  }

  function appendHistory(entry) {
    if (suppressAutosaveHooks) return;
    if (!entry || typeof entry !== 'object') return;
    authorityHistory.push({
      ...entry,
      atStateVersion: auth.stateVersion,
      t: Date.now()
    });
    if (authorityHistory.length > 400) {
      authorityHistory.splice(0, authorityHistory.length - 400);
    }
  }

  function applyAuthorityRestore(blob) {
    const a = blob;
    auth.lifecycle = a.lifecycle;
    auth.stateVersion = Number(a.stateVersion) || 0;
    auth.discipline = a.discipline || auth.discipline;
    auth.players = normalizePlayers(a.players || auth.players);
    auth.matchFormat = normalizeMatchFormat(a.matchFormat || auth.matchFormat);
    auth.boundaries.match = describeMatchFormat(auth.matchFormat);
    auth.match = structuredCloneSafe(a.match);
    auth.match.matchFormat = auth.matchFormat;
    auth.table = structuredCloneSafe(a.table);
    auth.rules = structuredCloneSafe(a.rules);
    auth.pendingShotIntent = a.pendingShotIntent
      ? structuredCloneSafe(a.pendingShotIntent)
      : null;
    auth.lastResolvedStrike = a.lastResolvedStrike
      ? structuredCloneSafe(a.lastResolvedStrike)
      : null;
    auth.lastPhysicalResult = a.lastPhysicalResult
      ? structuredCloneSafe(a.lastPhysicalResult)
      : null;
    auth.activeFlight = null;
    auth.settlementHandoff = null;
    matchSeq = Number(a.match?.matchSeq) || matchSeq;
    const ids = a.identitySets || {};
    settledShotIds.clear();
    (ids.settledShotIds || []).forEach((id) => settledShotIds.add(id));
    resolvedDecisionIds.clear();
    (ids.resolvedDecisionIds || []).forEach((id) => resolvedDecisionIds.add(id));
    completedGameIds.clear();
    (ids.completedGameIds || []).forEach((id) => completedGameIds.add(id));
    completedMatchIds.clear();
    (ids.completedMatchIds || []).forEach((id) => completedMatchIds.add(id));
    // Resume must not reuse shot_1, shot_2, … from the checkpoint — that skips
    // settlement (duplicate id) and leaves the breaker stuck after a dry break.
    advanceShotSeqPastSettledIds();
  }

  /** Keep shotSeq strictly above any restored / prior settled shot suffix. */
  function advanceShotSeqPastSettledIds() {
    let maxSeq = shotSeq;
    for (const id of settledShotIds) {
      const m = String(id).match(/_shot_(\d+)\b/);
      if (m) maxSeq = Math.max(maxSeq, Number(m[1]) || 0);
    }
    shotSeq = maxSeq;
  }

  if (restore) {
    applyAuthorityRestore(restore);
  }

  bus.emit(SESSION_EVENT_TYPES.SESSION_CREATED, {
    sessionId: auth.sessionId,
    discipline,
    restored: Boolean(restore),
    replayMode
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
      match: snapshotMatchPublic(auth.match),
      recoveryPolicy: auth.recoveryPolicy,
      units: {
        matchId: auth.match.matchId,
        gameId: auth.match.gameId,
        gameIndex: auth.match.gameIndex,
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
          shotId: auth.lastPhysicalResult.shotId ?? null,
          frames: auth.lastPhysicalResult.frames ?? null,
          tableHash: auth.lastPhysicalResult.tableHash ?? null,
          physical: auth.lastPhysicalResult.physical ?? null,
          preShotContext: auth.lastPhysicalResult.preShotContext ?? null
        }
        : null,
      settlementHandoff: auth.settlementHandoff,
      lastSettlementFault: auth.lastSettlementFault,
      lastSimulationFault: auth.lastSimulationFault,
      lastSettleTimings: auth.lastSettleTimings,
      settledShotCount: settledShotIds.size,
      boundaries: auth.boundaries,
      policyProfile: auth.policyProfile,
      matchSeed: auth.matchSeed,
      rngVersion: SESSION_RNG_VERSION,
      reproducibility: describeReproducibilityTuple({
        matchSeed: auth.matchSeed,
        policyProfile: auth.policyProfile,
        discipline: auth.discipline
      }),
      lastResolvedStrike: auth.lastResolvedStrike
        ? structuredCloneSafe(auth.lastResolvedStrike) || null
        : null,
      rngDrawCounts: auth.rng ? { ...auth.rng.drawCounts } : null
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
      case COMMAND_TYPES.START_NEXT_GAME:
        return startNextGame(command.payload);
      case COMMAND_TYPES.START_TABLE_RACK:
        return startTableRack({
          resetScores: false,
          newGame: false,
          ...command.payload
        });
      case COMMAND_TYPES.RESTART_TABLE_RACK:
      case COMMAND_TYPES.AUTHORIZE_LOCAL_RESTART:
        return authorizePhysicalRestart({
          resetScores: Boolean(command.payload?.resetScores),
          reason: command.payload?.reason || command.type,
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
      case COMMAND_TYPES.ACK_SETTLEMENT_FAULT:
        return ackSettlementFault();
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
    if (payload.matchFormat) {
      auth.matchFormat = normalizeMatchFormat(payload.matchFormat);
      auth.boundaries.match = describeMatchFormat(auth.matchFormat);
    }
    matchSeq += 1;
    const breakerSeat = payload.breakerSeat ?? 1;
    auth.match = createMatchState({
      sessionId: auth.sessionId,
      matchSeq,
      format: auth.matchFormat,
      breakerSeat
    });
    // Bind format onto match record for clinch evaluation
    auth.match.matchFormat = auth.matchFormat;
    auth.lastSettlementFault = null;
    auth.lastSimulationFault = null;
    resolvedDecisionIds.clear();
    // Keep prior completed ids scoped per match — clear game ids for new match
    completedGameIds.clear();
    const game = startGame({ breakerSeat, openingMatch: true });
    if (!game.ok) return game;
    if (payload.choosePocket) {
      const pocketed = applyOpeningPocketChoice(payload.choosePocket);
      if (!pocketed.ok) return pocketed;
    }
    appendHistory({
      type: 'start-match',
      matchId: auth.match.matchId,
      gameId: auth.match.gameId,
      breakerSeat: auth.match.lastBreaker,
      wins: structuredCloneSafe(auth.match.wins)
    });
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, {
      kind: 'start-match',
      matchId: auth.match.matchId
    });
    return { ok: true, events: ['start-match'] };
  }

  /** Host may supply opening OP pocket with START_MATCH / START_NEXT_GAME (still rules-applied). */
  function applyOpeningPocketChoice(option) {
    const pending = auth.rules?.pendingDecision;
    if (!pending || pending.kind !== 'choose-pocket') {
      return { ok: true };
    }
    if (!pending.options?.includes(option)) {
      return {
        ok: false,
        reason: REJECT_REASONS.DECISION_MISMATCH,
        errors: ['invalid-opening-pocket']
      };
    }
    return resolveDecision({
      decisionId: pending.id,
      option
    });
  }

  function startGame(payload = {}) {
    const breakerSeat = payload.breakerSeat ?? auth.match.lastBreaker ?? 1;
    if (!payload.openingMatch) {
      auth.match.gameIndex += 1;
    } else {
      auth.match.gameIndex = 1;
    }
    auth.match.gameId = createGameIdentity(auth.match.matchId, auth.match.gameIndex);
    auth.match.rackIndex = 0;
    auth.match.lastBreaker = breakerSeat;
    const rack = startTableRack({
      resetScores: true,
      breakerSeat,
      newGame: true
    });
    if (!rack.ok) return rack;
    bus.emit(SESSION_EVENT_TYPES.GAME_STARTED, {
      matchId: auth.match.matchId,
      gameId: auth.match.gameId,
      gameIndex: auth.match.gameIndex,
      breakerSeat
    });
    return rack;
  }

  function startNextGame(payload = {}) {
    if (auth.match.complete) {
      return {
        ok: false,
        reason: REJECT_REASONS.MATCH_ALREADY_COMPLETE,
        errors: ['match-already-complete']
      };
    }
    if (auth.lifecycle !== SESSION_LIFECYCLE.GAME_COMPLETE) {
      return {
        ok: false,
        reason: REJECT_REASONS.INVALID_LIFECYCLE,
        errors: [`lifecycle-${auth.lifecycle}`]
      };
    }
    const breakerSeat = payload.breakerSeat ?? resolveNextBreakerSeat({
      breakRule: auth.matchFormat.breakRule,
      lastBreaker: auth.match.lastBreaker,
      winner: auth.match.lastWinner
    });
    const started = startGame({ breakerSeat });
    if (!started.ok) return started;
    if (payload.choosePocket) {
      const pocketed = applyOpeningPocketChoice(payload.choosePocket);
      if (!pocketed.ok) return pocketed;
    }
    bus.emit(SESSION_EVENT_TYPES.NEXT_GAME_STARTED, {
      matchId: auth.match.matchId,
      gameId: auth.match.gameId,
      breakerSeat,
      wins: structuredCloneSafe(auth.match.wins)
    });
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, { kind: 'next-game' });
    return { ok: true, events: ['next-game'], breakerSeat };
  }

  /**
   * Physical rerack / local restart — same gameId; does not award wins.
   */
  function authorizePhysicalRestart({
    resetScores = false,
    reason = 'authorize-local-restart',
    breakerSeat = null
  } = {}) {
    if (auth.recoveryPolicy.allowHostRestart === false) {
      return {
        ok: false,
        reason: REJECT_REASONS.RESTART_NOT_AUTHORIZED,
        errors: ['host-restart-disabled']
      };
    }
    const seat = breakerSeat ?? auth.rules?.shooter ?? auth.match.lastBreaker ?? 1;
    // After a clinched match / finished single, rematch must START_MATCH (new rack + clear complete).
    if (
      auth.match?.complete
      || auth.lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE
      || auth.lifecycle === SESSION_LIFECYCLE.CLOSED
    ) {
      return startMatch({ breakerSeat: seat });
    }
    if (auth.lifecycle === SESSION_LIFECYCLE.GAME_COMPLETE) {
      return startNextGame({ breakerSeat: seat });
    }
    const rack = startTableRack({
      resetScores: Boolean(resetScores),
      breakerSeat: seat,
      newGame: false,
      physicalRerackOnly: true
    });
    if (!rack.ok) return rack;
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, {
      kind: 'authorized-physical-restart',
      reason,
      gameId: auth.match.gameId,
      resetScores: Boolean(resetScores)
    });
    return { ok: true, events: ['authorized-physical-restart'] };
  }

  function startTableRack({
    resetScores = false,
    breakerSeat = 1,
    newGame = false,
    physicalRerackOnly = false
  } = {}) {
    const priorScores = auth.rules?.scores;
    const nextGen = (auth.table?.tableRackGeneration || 0) + 1;
    // For Straight Pool, carry pointsToWin from matchFormat into the rules initial state.
    const straightPoolInit = discipline === 'straightpool' && auth.matchFormat?.pointsToWin != null
      ? { pointsToWin: auth.matchFormat.pointsToWin }
      : {};
    auth.rules = rulesMod.createInitialState({
      phase: 'break',
      shooter: breakerSeat,
      scores: resetScores || !priorScores
        ? { 1: 0, 2: 0 }
        : structuredCloneSafe(priorScores),
      ...straightPoolInit
    });

    // One Pocket: require CHOOSE_POCKET before break (authoritative decision).
    let awaitingPocket = false;
    if (discipline === 'onepocket') {
      const choose = requestChoosePocketDecision(breakerSeat, auth.rules, {
        breakerSeat
      });
      const planned = planApplyOutcomes(auth.rules, [choose]);
      if (planned.ok) {
        auth.rules = planned.nextRulesState;
        awaitingPocket = Boolean(auth.rules.pendingDecision);
      }
    }

    auth.table = createInitialPhysicalTable(discipline, {
      tableRackGeneration: nextGen,
      random: auth.rng?.streams?.rack
    });
    auth.pendingShotIntent = null;
    auth.activeFlight = null;
    auth.lastPhysicalResult = null;
    auth.settlementHandoff = null;
    auth.lastSettlementFault = null;
    auth.lastSimulationFault = null;
    auth.tableBeforeShot = null;
    auth.rulesBeforeShot = null;
    auth.lastSettleTimings = null;
    if (newGame) auth.match.rackIndex = 1;
    else if (auth.match.rackIndex === 0) auth.match.rackIndex = 1;
    else auth.match.rackIndex += 1;
    // physicalRerackOnly keeps gameId / match wins unchanged (Straight Pool–safe).
    void physicalRerackOnly;
    // New rack after resume/reset must not collide with restored settledShotIds.
    advanceShotSeqPastSettledIds();

    bumpVersion();
    if (awaitingPocket) {
      setLifecycle(SESSION_LIFECYCLE.AWAITING_DECISION);
      bus.emit(SESSION_EVENT_TYPES.DECISION_REQUIRED, {
        decision: structuredCloneSafe(auth.rules.pendingDecision),
        gameId: auth.match.gameId
      });
    } else {
      setLifecycle(SESSION_LIFECYCLE.RACK_ACTIVE);
    }
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, {
      kind: physicalRerackOnly ? 'physical-rerack' : 'table-rack',
      tableRackGeneration: auth.table.tableRackGeneration,
      gameId: auth.match.gameId,
      resetScores: Boolean(resetScores),
      ballCount: auth.table.balls.length
    });
    return { ok: true, events: [physicalRerackOnly ? 'physical-rerack' : 'table-rack'] };
  }

  /**
   * Trusted strike kind from session player configuration — never from command payload.
   * Human cannot select computer jitter by forging strikeKind on intent.
   */
  function trustedStrikeKindForShooter() {
    const seat = auth.rules?.shooter;
    const p = (auth.players || []).find((pl) => Number(pl.seat) === Number(seat));
    return p?.controller === 'computer' ? 'computer' : 'human';
  }

  function submitShotIntent(payload) {
    if (auth.rules?.pendingDecision || auth.lifecycle === SESSION_LIFECYCLE.AWAITING_DECISION) {
      return {
        ok: false,
        reason: REJECT_REASONS.DECISION_MISMATCH,
        errors: ['shot-blocked-pending-decision']
      };
    }
    const raw = payload?.intent || payload || {};
    // Strip client-supplied strikeKind — authority overwrites from trusted config.
    const { strikeKind: _ignoredStrikeKind, ...safePayload } = raw;
    void _ignoredStrikeKind;
    const checked = validateShotIntent(safePayload);
    if (!checked.ok) {
      return {
        ok: false,
        reason: REJECT_REASONS.INVALID_SCHEMA,
        errors: checked.errors
      };
    }
    checked.intent.strikeKind = trustedStrikeKindForShooter();
    if (checked.intent.callProvided) {
      const context = validateCallForTable(checked.intent.call, {
        discipline: auth.discipline,
        table: auth.table,
        allowPartial: false
      });
      if (!context.ok) {
        return {
          ok: false,
          reason: REJECT_REASONS.INVALID_SCHEMA,
          errors: context.errors
        };
      }
    } else if (auth.rules?.call?.ballId != null) {
      const context = validateCallForTable(auth.rules.call, {
        discipline: auth.discipline,
        table: auth.table,
        allowPartial: false
      });
      if (!context.ok) {
        return {
          ok: false,
          reason: REJECT_REASONS.INVALID_SCHEMA,
          errors: context.errors
        };
      }
    }
    auth.pendingShotIntent = checked.intent;
    if (checked.intent.callProvided) {
      const committed = checked.intent.call;
      auth.pendingShotIntent = {
        ...checked.intent,
        call: committed?.ballId == null && committed?.pocketId == null
          ? { ...(auth.rules?.call || { ballId: null, pocketId: null }), ballId: null, pocketId: null }
          : { ...committed }
      };
      auth.rules = {
        ...auth.rules,
        call: { ...auth.pendingShotIntent.call }
      };
    } else {
      // Omitted call information keeps the call committed with SET_CALL.
      const committed = auth.rules?.call || { ballId: null, pocketId: null };
      auth.pendingShotIntent = {
        ...checked.intent,
        call: { ballId: committed.ballId ?? null, pocketId: committed.pocketId ?? null }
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

    // Approved D1: cannot shoot while BIH without a legal committed cue pose.
    const cue = auth.table?.cueBall;
    const bihActive = Boolean(cue?.ballInHand);
    if (bihActive) {
      if (!cue.placementCommitted) {
        return {
          ok: false,
          reason: REJECT_REASONS.INVALID_SCHEMA,
          errors: ['cue-placement-not-committed']
        };
      }
      const region = cue.region || 'anywhere';
      const placeCheck = validateCuePlacement({
        x: cue.x,
        y: cue.y,
        table: auth.table,
        region
      });
      if (!placeCheck.ok) {
        return {
          ok: false,
          reason: REJECT_REASONS.INVALID_SCHEMA,
          errors: ['cue-illegal-at-begin', ...(placeCheck.errors || [])]
        };
      }
    }

    // Re-assert trusted strikeKind at begin (defense in depth).
    auth.pendingShotIntent = {
      ...auth.pendingShotIntent,
      strikeKind: trustedStrikeKindForShooter()
    };

    const resolved = resolveStrikeFromIntent(auth.pendingShotIntent, {
      profile: auth.policyProfile,
      shippingPolicy: auth.shippingPolicy,
      random: auth.policyRandom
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
    auth.rulesBeforeShot = structuredCloneSafe(auth.rules);
    const preShotContext = capturePreShotContext({
      shotId,
      rules: auth.rules,
      intent: auth.pendingShotIntent,
      table: auth.table,
      strike: resolved.strike
    });

    // Clear BIH + kitchen BEFORE creating the flight. Clearing after left ballInHand
    // on the in-flight cue copy; settlement then restored BIH after every legal make.
    auth.table = {
      ...auth.table,
      cueBall: normalizeCue({
        ...auth.table.cueBall,
        ballInHand: false,
        region: null,
        placementCommitted: false
      })
    };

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
    // Record resolved strike for physical reproduction without re-running policy/AI/meter.
    auth.lastResolvedStrike = {
      shotId,
      matchSeed: auth.matchSeed,
      seedRef: resolved.strike?.seedRef ?? `${auth.matchSeed}:strike`,
      tableHashBefore: preShotContext.tableHash,
      tableBefore: structuredCloneSafe(auth.tableBeforeShot),
      strike: structuredCloneSafe(resolved.strike),
      intent: structuredCloneSafe(auth.pendingShotIntent),
      policyProfile: auth.policyProfile,
      reproducibility: describeReproducibilityTuple({
        matchSeed: auth.matchSeed,
        policyProfile: auth.policyProfile,
        discipline: auth.discipline
      })
    };
    bumpVersion();
    setLifecycle(SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
    bus.emit(SESSION_EVENT_TYPES.SHOT_BEGAN, {
      shotId,
      policyProfile: auth.policyProfile,
      temporaryPolicy: auth.policyProfile === TEMPORARY_POLICY_PROFILE,
      resolvedStrike: structuredCloneSafe(resolved.strike),
      tableHashBefore: preShotContext.tableHash,
      seedRef: auth.lastResolvedStrike.seedRef
    });
    appendHistory({
      type: 'shot-began',
      shotId,
      resolvedStrike: structuredCloneSafe(auth.lastResolvedStrike)
    });
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, { kind: 'shot-began', shotId });
    return { ok: true, events: ['shot-began'], shotId, resolvedStrike: auth.lastResolvedStrike };
  }

  function placeCue(payload) {
    const x = payload?.x;
    const y = payload?.y;
    const priorCue = auth.table?.cueBall || {};
    const bih = Boolean(priorCue.ballInHand);
    const breakKitchen = auth.rules?.phase === 'break' && !bih;
    const region = payload?.region
      || priorCue.region
      || (breakKitchen ? 'kitchen' : (bih ? 'anywhere' : 'anywhere'));
    const enforceKitchen = region === 'kitchen' || breakKitchen
      || (bih && priorCue.region === 'kitchen');
    const checked = validateCuePlacement({
      x,
      y,
      table: auth.table,
      region: enforceKitchen ? 'kitchen' : 'anywhere'
    });
    if (!checked.ok) {
      // Rejected commit: do not mutate table / consume BIH (approved D1).
      return {
        ok: false,
        reason: REJECT_REASONS.INVALID_SCHEMA,
        errors: checked.errors
      };
    }
    // BIH rights retained until BEGIN_SHOT (shipping clears on shoot, not drag).
    // Break kitchen place is not BIH — commit pose only.
    const retainBih = bih;
    auth.table = {
      ...auth.table,
      cueBall: normalizeCue({
        ...priorCue,
        x,
        y,
        vx: 0,
        vy: 0,
        visible: true,
        isMoving: false,
        ballInHand: retainBih,
        region: retainBih
          ? (enforceKitchen ? 'kitchen' : (priorCue.region || 'anywhere'))
          : (enforceKitchen ? 'kitchen' : null),
        placementCommitted: true
      })
    };
    bumpVersion();
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, {
      kind: 'place-cue',
      region: enforceKitchen ? 'kitchen' : 'anywhere',
      ballInHandRetained: retainBih
    });
    return { ok: true, events: ['place-cue'] };
  }

  function setCall(payload) {
    const checked = validateCall({
      ballId: payload?.ballId ?? null,
      pocketId: payload?.pocketId ?? null
    });
    if (!checked.ok) {
      return {
        ok: false,
        reason: REJECT_REASONS.INVALID_SCHEMA,
        errors: checked.errors
      };
    }
    if (checked.present) {
      const context = validateCallForTable(checked.call, {
        discipline: auth.discipline,
        table: auth.table,
        allowPartial: true
      });
      if (!context.ok) {
        return {
          ok: false,
          reason: REJECT_REASONS.INVALID_SCHEMA,
          errors: context.errors
        };
      }
    }
    if (!checked.present) return { ok: true, events: ['set-call-unchanged'] };
    auth.rules = {
      ...auth.rules,
      call: { ...checked.call }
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
    const decisionId = payload?.decisionId ?? pending.id;
    if (resolvedDecisionIds.has(decisionId)) {
      return {
        ok: false,
        reason: REJECT_REASONS.DUPLICATE_DECISION,
        errors: [`already-resolved-${decisionId}`]
      };
    }
    if (decisionGate) {
      return {
        ok: false,
        reason: REJECT_REASONS.DECISION_MISMATCH,
        errors: ['reentrant-decision']
      };
    }

    decisionGate = true;
    try {
      const prepared = prepareDecisionSettlement({
        rulesState: auth.rules,
        table: auth.table,
        discipline: auth.discipline,
        command: {
          decisionId,
          actorId: pending.toPlayer,
          option: payload?.option,
          expectedStateVersion: auth.rules.stateVersion,
          payload
        },
        applyDecision: (state, decision) => rulesMod.applyDecision(state, decision),
        resolutionId: decisionId,
        random: auth.rng?.streams?.rack
      });
      auth.lastDecisionTimings = prepared.timings || null;
      if (!prepared.ok) {
        return {
          ok: false,
          reason: REJECT_REASONS.DECISION_MISMATCH,
          errors: prepared.errors || ['decision-settle-failed']
        };
      }

      // Atomic commit of decision rules + table
      auth.rules = structuredCloneSafe(prepared.proposal.nextRulesState);
      auth.table = clonePhysicalTable(prepared.proposal.nextTable);
      resolvedDecisionIds.add(decisionId);
      bumpVersion();

      const terminal = prepared.proposal.gameTerminal;
      if (terminal) {
        applyGameTerminal(terminal, { source: 'decision', decisionId });
      } else if (auth.rules.pendingDecision) {
        setLifecycle(SESSION_LIFECYCLE.AWAITING_DECISION);
        bus.emit(SESSION_EVENT_TYPES.DECISION_REQUIRED, {
          decision: structuredCloneSafe(auth.rules.pendingDecision)
        });
      } else {
        setLifecycle(SESSION_LIFECYCLE.RACK_ACTIVE);
      }

      bus.emit(SESSION_EVENT_TYPES.DECISION_RESOLVED, {
        decisionId,
        kind: pending?.kind ?? null,
        option: payload?.option ?? null,
        toPlayer: pending?.toPlayer ?? null,
        shooter: auth.rules?.shooter ?? null,
        gameId: auth.match.gameId,
        outcomeTypes: (prepared.proposal.outcomes || []).map((o) => o.type)
      });
      appendHistory({
        type: 'decision-resolved',
        decisionId,
        kind: pending?.kind ?? null,
        option: payload?.option ?? null,
        gameId: auth.match.gameId
      });
      bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, {
        kind: 'decision',
        decisionId
      });
      return { ok: true, events: ['decision-resolved'] };
    } finally {
      decisionGate = false;
    }
  }

  /**
   * Simulation fault recovery: restore complete pre-shot gameplay state.
   * Distinct from settlement fault recovery (rules/placement failure after physics).
   */
  function ackSimulationFault() {
    if (auth.lifecycle !== SESSION_LIFECYCLE.SIMULATION_FAULT) {
      return { ok: false, reason: 'not-in-simulation-fault' };
    }
    if (!auth.tableBeforeShot || !auth.rulesBeforeShot) {
      return { ok: false, reason: 'pre-shot-state-unavailable' };
    }
    if (auth.tableBeforeShot) {
      auth.table = clonePhysicalTable(auth.tableBeforeShot);
    }
    if (auth.rulesBeforeShot) {
      auth.rules = structuredCloneSafe(auth.rulesBeforeShot);
    }
    auth.activeFlight = null;
    auth.pendingShotIntent = null;
    auth.lastPhysicalResult = null;
    auth.settlementHandoff = null;
    // Keep lastSimulationFault for diagnostics (D2) — does not grant restart.
    auth.tableBeforeShot = null;
    auth.rulesBeforeShot = null;
    auth.lastSettleTimings = null;
    bumpVersion();
    setLifecycle(SESSION_LIFECYCLE.RACK_ACTIVE);
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, {
      kind: 'ack-simulation-fault',
      recovery: 'pre-shot-table-rules-intent-cleared',
      restartAuthorized: false
    });
    return { ok: true, events: ['ack-simulation-fault'] };
  }

  /**
   * Settlement fault recovery: undo failed settle by restoring pre-shot
   * table + rules. Post-physics table is discarded (shot treated as not applied).
   */
  function ackSettlementFault() {
    if (auth.lifecycle !== SESSION_LIFECYCLE.SETTLEMENT_FAULT) {
      return { ok: false, reason: 'not-in-settlement-fault' };
    }
    if (!auth.tableBeforeShot || !auth.rulesBeforeShot) {
      return { ok: false, reason: 'pre-shot-state-unavailable' };
    }
    if (auth.tableBeforeShot) {
      auth.table = clonePhysicalTable(auth.tableBeforeShot);
    }
    if (auth.rulesBeforeShot) {
      auth.rules = structuredCloneSafe(auth.rulesBeforeShot);
    }
    auth.activeFlight = null;
    auth.pendingShotIntent = null;
    auth.settlementHandoff = null;
    // Keep lastPhysicalResult + lastSettlementFault for diagnostics / reproduction
    auth.tableBeforeShot = null;
    auth.rulesBeforeShot = null;
    bumpVersion();
    setLifecycle(SESSION_LIFECYCLE.RACK_ACTIVE);
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, {
      kind: 'ack-settlement-fault',
      recovery: 'pre-shot-table-rules-restored',
      restartAuthorized: false
    });
    return { ok: true, events: ['ack-settlement-fault'] };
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

    const physicsMs = finalized.frames; // frames counted; wall time set by caller
    auth.lastPhysicalResult = {
      shotId: finalized.shotId,
      physical: finalized.physical,
      frames: finalized.frames,
      tableHash: finalized.tableHash,
      preShotContext: finalized.preShotContext
    };
    // Provisional post-physics table visible during settlement prep; commit replaces with placed table.
    auth.table = finalized.nextTable;
    auth.settlementHandoff = {
      ready: true,
      phase: 'awaiting-settlement',
      shotId: finalized.shotId,
      physical: finalized.physical,
      preShotContext: finalized.preShotContext,
      physicsTable: finalized.nextTable,
      stateVersionAtHandoff: auth.stateVersion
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

    return settleFromHandoff({
      shotId: finalized.shotId,
      physical: finalized.physical,
      preShotContext: finalized.preShotContext,
      physicsTable: finalized.nextTable,
      frames: finalized.frames,
      physicsMs
    });
  }

  /**
   * Atomic settlement path — exactly-once per shotId.
   */
  function settleFromHandoff({
    shotId,
    physical,
    preShotContext,
    physicsTable,
    frames,
    physicsMs
  }) {
    if (settleGate) {
      return lockSettlementFault({
        shotId,
        errors: ['reentrant-settlement'],
        stage: 'gate'
      });
    }
    if (settledShotIds.has(shotId)) {
      // Should not happen after shotSeq restore — recover from stuck awaiting_settlement.
      auth.settlementHandoff = null;
      auth.activeFlight = null;
      if (auth.lifecycle === SESSION_LIFECYCLE.AWAITING_SETTLEMENT) {
        setLifecycle(
          auth.rules?.pendingDecision
            ? SESSION_LIFECYCLE.AWAITING_DECISION
            : SESSION_LIFECYCLE.RACK_ACTIVE
        );
      }
      bumpVersion();
      bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, {
        kind: 'duplicate-settlement-recovered',
        shotId
      });
      return {
        ok: false,
        reason: REJECT_REASONS.DUPLICATE_SETTLEMENT,
        errors: [`already-settled-${shotId}`],
        snapshot: getSnapshot()
      };
    }
    if (!auth.settlementHandoff || auth.settlementHandoff.shotId !== shotId) {
      return lockSettlementFault({
        shotId,
        errors: ['invalid-settlement-handoff'],
        stage: 'handoff-identity',
        reason: REJECT_REASONS.INVALID_SETTLEMENT_HANDOFF
      });
    }

    settleGate = true;
    const t0 = performance.now();
    try {
      const rulesForEval = auth.rulesBeforeShot
        || preShotContext?.rulesSnapshot
        || auth.rules;

      const prepared = prepareAtomicSettlement({
        discipline: auth.discipline,
        rulesState: rulesForEval,
        physical,
        preShotContext,
        physicsTable,
        shotId,
        random: auth.rng?.streams?.rack
      });

      if (!prepared.ok) {
        auth.lastSettleTimings = {
          ...prepared.timings,
          physicsFrames: frames,
          totalSettleMs: performance.now() - t0
        };
        return lockSettlementFault({
          shotId,
          errors: prepared.errors,
          stage: prepared.diagnostic?.stage || 'prepare',
          diagnostic: prepared.diagnostic,
          timings: auth.lastSettleTimings
        });
      }

      const commitMs0 = performance.now();
      const snapshot = commitSettlementProposal(prepared.proposal);
      const commitMs = performance.now() - commitMs0;
      auth.lastSettleTimings = {
        ...prepared.timings,
        commitMs,
        physicsFrames: frames,
        physicsMs: physicsMs ?? null,
        totalSettleMs: performance.now() - t0
      };

      return {
        ok: true,
        shotId,
        physical,
        settled: true,
        timings: auth.lastSettleTimings,
        snapshot
      };
    } finally {
      settleGate = false;
    }
  }

  /**
   * Claim exclusive animation stepping for this session (bridge / host rAF).
   * Prevents two PresentationBridge instances from advancing the same match.
   */
  function claimAnimationOwner(ownerId) {
    if (ownerId == null || ownerId === '') {
      return { ok: false, reason: 'missing-owner-id' };
    }
    if (animationOwnerId != null && animationOwnerId !== ownerId) {
      return {
        ok: false,
        reason: 'animation-owner-held',
        errors: [`held-by-${animationOwnerId}`]
      };
    }
    animationOwnerId = ownerId;
    return { ok: true, ownerId };
  }

  function releaseAnimationOwner(ownerId) {
    if (animationOwnerId === ownerId) {
      animationOwnerId = null;
      return { ok: true };
    }
    return {
      ok: false,
      reason: 'not-owner',
      errors: [`held-by-${animationOwnerId}`]
    };
  }

  /**
   * Incremental physics step (same simulateFrame path as headless).
   * Scheduling API — not a networked player command.
   * When an animation owner is claimed, only that owner may step.
   */
  function stepPhysicsFrame(opts = {}) {
    if (auth.lifecycle !== SESSION_LIFECYCLE.SHOT_IN_FLIGHT || !auth.activeFlight) {
      return {
        ok: false,
        reason: REJECT_REASONS.INVALID_LIFECYCLE,
        errors: ['no-active-flight']
      };
    }
    if (animationOwnerId != null) {
      const caller = opts.ownerId;
      if (caller !== animationOwnerId) {
        return {
          ok: false,
          reason: 'animation-owner-mismatch',
          errors: [`expected-${animationOwnerId}`, `got-${caller}`]
        };
      }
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
    // Hot path: never immutableClone the full session on every rAF frame.
    // Callers that need authority use getSnapshot() / getLifecycle() explicitly.
    return {
      ok: true,
      allStopped: false,
      frameIndex: auth.activeFlight.frameIndex,
      lifecycle: auth.lifecycle,
      ...(opts.includeSnapshot ? { snapshot: getSnapshot() } : {})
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
    // Reject dual advancement while a bridge/rAF owner is animating.
    if (animationOwnerId != null && !opts.forceBypassAnimationOwner) {
      return {
        ok: false,
        reason: 'animation-owner-held',
        errors: [`held-by-${animationOwnerId}`]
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
    if (!proposal.shotId) {
      throw new Error('commitSettlementProposal requires shotId');
    }
    if (settledShotIds.has(proposal.shotId)) {
      throw new Error(`duplicate-settlement-${proposal.shotId}`);
    }
    if (!proposal.nextTable) {
      throw new Error('commitSettlementProposal requires nextTable (placement applied)');
    }

    // Atomic commit: rules + table + lifecycle + metadata together.
    auth.rules = structuredCloneSafe(proposal.nextRulesState);
    // The call belonged to the settled shot. The next shot starts without it
    // unless a player commits a new call.
    if (auth.rules && auth.rules.call) {
      auth.rules.call = { ballId: null, pocketId: null };
    }
    auth.table = clonePhysicalTable(proposal.nextTable);
    auth.pendingShotIntent = null;
    auth.settlementHandoff = null;
    auth.lastSettlementFault = null;
    auth.tableBeforeShot = null;
    auth.rulesBeforeShot = null;
    settledShotIds.add(proposal.shotId);
    bumpVersion();

    const terminal = proposal.gameTerminal;
    if (terminal?.kind === 'rack-win' || terminal?.kind === 'game-loss') {
      applyGameTerminal(terminal, { source: 'settlement', shotId: proposal.shotId });
    } else if (auth.rules.pendingDecision) {
      setLifecycle(SESSION_LIFECYCLE.AWAITING_DECISION);
      bus.emit(SESSION_EVENT_TYPES.DECISION_REQUIRED, {
        decision: structuredCloneSafe(auth.rules.pendingDecision)
      });
    } else {
      setLifecycle(SESSION_LIFECYCLE.RACK_ACTIVE);
    }

    bus.emit(SESSION_EVENT_TYPES.RULES_EVALUATED, {
      shotId: proposal.shotId,
      outcomeTypes: (proposal.outcomes || []).map((o) => o.type)
    });
    bus.emit(SESSION_EVENT_TYPES.SETTLEMENT_COMMITTED, {
      shotId: proposal.shotId,
      gameId: auth.match.gameId,
      outcomeTypes: (proposal.outcomes || []).map((o) => o.type),
      /** Structured outcomes for presentation (coaching) — do not re-evaluate rules in React. */
      outcomes: structuredCloneSafe(proposal.outcomes || []),
      pendingDecision: Boolean(auth.rules.pendingDecision),
      gameTerminal: terminal ? structuredCloneSafe(terminal) : null,
      rulesSnapshot: structuredCloneSafe(auth.rules),
      /** Who shot + what dropped — read-only facts for stats (never fed back into rules). */
      shot: summarizeSettledShot(proposal, auth.lastPhysicalResult)
    });
    appendHistory({
      type: 'settlement-committed',
      shotId: proposal.shotId,
      gameId: auth.match.gameId,
      tableHash: auth.lastPhysicalResult?.tableHash ?? null,
      lifecycle: auth.lifecycle,
      shooter: auth.rules?.shooter ?? null,
      wins: structuredCloneSafe(auth.match?.wins)
    });
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, {
      kind: 'settlement',
      shotId: proposal.shotId
    });
    return getSnapshot();
  }

  /**
   * Exactly-once game completion + match clinch evaluation.
   * Physical reracks never call this.
   */
  function applyGameTerminal(terminal, meta = {}) {
    const gameId = auth.match.gameId;
    if (!gameId) {
      return { ok: false, errors: ['missing-gameId'] };
    }
    if (completedGameIds.has(gameId)) {
      // Do not award a second win for the same gameId.
      bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, {
        kind: 'duplicate-game-complete-suppressed',
        gameId,
        ...meta
      });
      if (auth.match.complete) setLifecycle(SESSION_LIFECYCLE.MATCH_COMPLETE);
      else setLifecycle(SESSION_LIFECYCLE.GAME_COMPLETE);
      return { ok: true, duplicate: true };
    }

    const winner = terminal.winner;
    completedGameIds.add(gameId);
    if (winner === 1 || winner === 2) {
      auth.match.wins[winner] = (auth.match.wins[winner] || 0) + 1;
      auth.match.lastWinner = winner;
    }
    auth.match.lastCompletedGameId = gameId;

    const clinched = evaluateMatchClinch(auth.match.wins, auth.matchFormat);
    bus.emit(SESSION_EVENT_TYPES.GAME_COMPLETE, {
      matchId: auth.match.matchId,
      gameId,
      terminal: structuredCloneSafe(terminal),
      wins: structuredCloneSafe(auth.match.wins),
      ...meta
    });

    if (clinched) {
      if (!completedMatchIds.has(auth.match.matchId)) {
        completedMatchIds.add(auth.match.matchId);
        auth.match.complete = true;
        auth.match.winner = clinched;
        setLifecycle(SESSION_LIFECYCLE.MATCH_COMPLETE);
        bus.emit(SESSION_EVENT_TYPES.MATCH_COMPLETE, {
          matchId: auth.match.matchId,
          winner: clinched,
          wins: structuredCloneSafe(auth.match.wins),
          format: structuredCloneSafe(auth.matchFormat)
        });
      } else {
        setLifecycle(SESSION_LIFECYCLE.MATCH_COMPLETE);
      }
    } else {
      setLifecycle(SESSION_LIFECYCLE.GAME_COMPLETE);
    }
    return { ok: true, clinched };
  }

  function lockSettlementFault(diagnostic) {
    auth.lastSettlementFault = structuredCloneSafe(diagnostic);
    // Do not partially apply rules. Keep post-physics table provisional for diagnostics;
    // ACK_SETTLEMENT_FAULT restores pre-shot table+rules.
    auth.activeFlight = null;
    setLifecycle(SESSION_LIFECYCLE.SETTLEMENT_FAULT);
    bumpVersion();
    bus.emit(SESSION_EVENT_TYPES.SETTLEMENT_FAULT, {
      shotId: diagnostic?.shotId ?? null,
      errors: diagnostic?.errors || [],
      stage: diagnostic?.stage || null
    });
    return {
      ok: false,
      reason: diagnostic?.reason || REJECT_REASONS.INVALID_SETTLEMENT_HANDOFF,
      errors: diagnostic?.errors || [],
      snapshot: getSnapshot()
    };
  }

  return {
    dispatch,
    getSnapshot,
    /** Lightweight lifecycle read — no clone / serialize walk. */
    getLifecycle: () => auth.lifecycle,
    getMatchSeed: () => auth.matchSeed,
    getRngStream: (streamId) => {
      const fn = auth.rng?.streams?.[streamId];
      return typeof fn === 'function' ? fn : Math.random;
    },
    getLastResolvedStrike: () => (
      auth.lastResolvedStrike ? structuredCloneSafe(auth.lastResolvedStrike) : null
    ),
    getReproducibilityTuple: () => describeReproducibilityTuple({
      matchSeed: auth.matchSeed,
      policyProfile: auth.policyProfile,
      discipline: auth.discipline
    }),
    /** Phase 6 — in-memory authority history (bounded). */
    getAuthorityHistory: () => authorityHistory.map((e) => structuredCloneSafe(e)),
    isReplaySession: () => Boolean(auth.replayMode),
    subscribe: bus.subscribe,
    /** Physics scheduling (server/local) — not player command envelopes */
    stepPhysicsFrame,
    runPhysicsUntilRest,
    /**
     * Authority-only: an unexpected exception interrupted an active flight.
     * Moves the session into simulation_fault so host recovery can restore the
     * pre-shot state. Not a player command.
     */
    reportSimulationException: (reason = 'simulation-exception') => {
      if (auth.lifecycle !== SESSION_LIFECYCLE.SHOT_IN_FLIGHT || !auth.activeFlight) {
        return { ok: false, reason: 'no-active-flight', lifecycle: auth.lifecycle };
      }
      return enterSimulationFault(auth.activeFlight, reason, { exception: true });
    },
    /** Release event subscribers when the owning room is removed. */
    dispose: () => {
      bus.clearListeners?.();
      bus.clearLog?.();
    },
    claimAnimationOwner,
    releaseAnimationOwner,
    getAnimationOwnerId: () => animationOwnerId,
    /**
     * Lightweight read-only table for Canvas (flight positions while animating).
     * Not a deep authority snapshot — bridge must not mutate returned objects.
     */
    getRenderTable: () => {
      if (auth.activeFlight && auth.lifecycle === SESSION_LIFECYCLE.SHOT_IN_FLIGHT) {
        return Object.freeze({
          cueBall: Object.freeze({ ...auth.activeFlight.cueBall }),
          balls: Object.freeze(
            (auth.activeFlight.balls || []).map((b) => Object.freeze({ ...b }))
          ),
          source: 'flight',
          shotId: auth.activeFlight.shotId,
          frameIndex: auth.activeFlight.frameIndex
        });
      }
      const t = auth.table || {};
      return Object.freeze({
        cueBall: Object.freeze({ ...(t.cueBall || {}) }),
        balls: Object.freeze((t.balls || []).map((b) => Object.freeze({ ...b }))),
        source: 'table',
        shotId: null,
        frameIndex: null
      });
    },
    getSettlementHandoff: () => (
      auth.settlementHandoff ? immutableClone(auth.settlementHandoff) : null
    ),
    /** Last settle timing breakdown (actual measurements when present) */
    getLastSettleTimings: () => (
      auth.lastSettleTimings ? structuredCloneSafe(auth.lastSettleTimings) : null
    ),
    getLastDecisionTimings: () => (
      auth.lastDecisionTimings ? structuredCloneSafe(auth.lastDecisionTimings) : null
    ),
    _internal: {
      prepareSettlementProposal: (args) => prepareSettlementProposal(args),
      prepareAtomicSettlement: (args) => prepareAtomicSettlement(args),
      prepareDecisionSettlement: (args) => prepareDecisionSettlement(args),
      commitSettlementProposal,
      lockSettlementFault,
      settleFromHandoff,
      applyGameTerminal,
      hasSettledShotId: (id) => settledShotIds.has(id),
      hasCompletedGameId: (id) => completedGameIds.has(id),
      hasCompletedMatchId: (id) => completedMatchIds.has(id),
      hasResolvedDecisionId: (id) => resolvedDecisionIds.has(id),
      getAuthRules: () => structuredCloneSafe(auth.rules),
      getEventLog: () => bus.drainOrdered(),
      readForAi: () => getSnapshot(),
      getActiveFlight: () => (auth.activeFlight
        ? { shotId: auth.activeFlight.shotId, frameIndex: auth.activeFlight.frameIndex }
        : null),
      exportIdentitySets: () => ({
        settledShotIds: [...settledShotIds],
        resolvedDecisionIds: [...resolvedDecisionIds],
        completedGameIds: [...completedGameIds],
        completedMatchIds: [...completedMatchIds]
      }),
      exportMatchAuthority: () => structuredCloneSafe(auth.match),
      appendHistory,
      /** Test-only: patch cue BIH / placementCommitted without a player command. */
      patchCueBall: (patch = {}) => {
        auth.table = {
          ...auth.table,
          cueBall: normalizeCue({
            ...(auth.table.cueBall || {}),
            ...patch
          })
        };
        bumpVersion();
        return getSnapshot();
      },
      /** Replay-only: replace physical table for recorded-strike preview (no settle). */
      replaceTableForReplay: (table) => {
        if (!auth.replayMode) {
          return { ok: false, reason: 'not-replay-session' };
        }
        auth.table = clonePhysicalTable(table);
        bumpVersion();
        return { ok: true, snapshot: getSnapshot() };
      }
    }
  };
}

function normalizePlayers(players) {
  const list = Array.isArray(players) && players.length
    ? players
    : [{ id: 'player1', seat: 1 }, { id: 'player2', seat: 2 }];
  return list.map((p, i) => ({
    id: p.id,
    seat: p.seat != null ? Number(p.seat) : (i + 1),
    /**
     * Trusted controller kind (session construction / host config only).
     * Drives strike policy human vs computer — never from command payload.
     */
    controller: p.controller === 'computer' ? 'computer' : 'human'
  }));
}
