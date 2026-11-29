/**
 * Phase 4A — createGameSession factory (browser-independent).
 * Does not replace React production settle path.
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
import { validateShotIntent, describeShotPolicyBoundary } from './shotPolicyBoundary.js';
import {
  prepareSettlementProposal,
  describeSettleBoundary
} from './settleBoundary.js';

const SHIPPING = new Set(['nineball', 'tenball', 'eightball', 'onepocket']);

/**
 * @param {object} config
 * @param {string} config.discipline
 * @param {object} [config.matchFormat]
 * @param {Array<{ id: string|number, seat?: number }>} [config.players]
 * @param {string[]} [config.systemActorIds]
 */
export function createGameSession(config = {}) {
  const discipline = config.discipline;
  if (!SHIPPING.has(discipline)) {
    throw new Error(`Unsupported discipline for Phase 4A: ${discipline}`);
  }
  const rulesMod = getDisciplineRules(discipline);
  const players = normalizePlayers(config.players);
  const bus = createEventBus();
  const seenCommandIds = new Set();

  /** Authoritative internal state — never exposed by reference. */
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
    /** Physical table placeholder — full physics ownership in 4B/4C. */
    table: { balls: [], cueBall: null, tableRackGeneration: 0 },
    rules: null,
    pendingShotIntent: null,
    lastSettlementFault: null,
    boundaries: {
      shotPolicy: describeShotPolicyBoundary(),
      settle: describeSettleBoundary()
    }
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
      /**
       * Hierarchy: session > match > game > tableRack.
       * tableRackGeneration increments on physical rerack without resetting scores.
       */
      units: {
        match: auth.match.gameIndex,
        game: auth.match.gameIndex,
        tableRackGeneration: auth.table.tableRackGeneration
      },
      table: auth.table,
      rules: auth.rules,
      pendingShotIntent: auth.pendingShotIntent,
      pendingDecision: auth.rules?.pendingDecision ?? null,
      lastSettlementFault: auth.lastSettlementFault,
      boundaries: auth.boundaries
    };
    assertSerializable(snap, 'session-snapshot');
    return immutableClone(snap);
  }

  /**
   * @param {object} command
   * @param {{ actorId: string|number, adapter?: string, allowSystem?: boolean }} trustedContext
   */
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

    // Accept identity before mutation so duplicates are sticky even if apply throws.
    seenCommandIds.add(normalized.commandId);

    try {
      const applied = applyAuthorized(normalized, trustedContext);
      if (!applied.ok) {
        // Application-level reject after auth — still recorded as seen.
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
      case COMMAND_TYPES.PLACE_CUE:
        return placeCue(command.payload);
      case COMMAND_TYPES.SET_CALL:
        return setCall(command.payload);
      case COMMAND_TYPES.RESOLVE_DECISION:
        return resolveDecision(command.payload);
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
    const game = startGame({ breakerSeat: payload.breakerSeat ?? 1 });
    if (!game.ok) return game;
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, { kind: 'start-match' });
    return { ok: true, events: ['start-match'] };
  }

  function startGame(payload = {}) {
    auth.match.gameIndex += auth.rules ? 1 : 0;
    auth.match.rackIndex = 0;
    // New game resets scores; physical rack is separate.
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
    auth.rules = rulesMod.createInitialState({
      phase: 'break',
      shooter: breakerSeat,
      scores: resetScores || !priorScores
        ? { 1: 0, 2: 0 }
        : structuredCloneSafe(priorScores)
    });
    auth.table = {
      balls: [],
      cueBall: null,
      // Physical rerack increments generation without implying game over.
      tableRackGeneration: (auth.table?.tableRackGeneration || 0) + 1
    };
    auth.pendingShotIntent = null;
    auth.lastSettlementFault = null;
    auth.match.rackIndex += newGame ? 0 : (auth.match.rackIndex > 0 || auth.rules ? 1 : 0);
    if (newGame) auth.match.rackIndex = 1;
    else if (auth.match.rackIndex === 0) auth.match.rackIndex = 1;

    bumpVersion();
    setLifecycle(SESSION_LIFECYCLE.RACK_ACTIVE);
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, {
      kind: 'table-rack',
      tableRackGeneration: auth.table.tableRackGeneration,
      resetScores: Boolean(resetScores)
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
    bus.emit(SESSION_EVENT_TYPES.SHOT_INTENT_RECORDED, {
      intent: structuredCloneSafe(checked.intent)
    });
    bus.emit(SESSION_EVENT_TYPES.STATE_COMMITTED, { kind: 'shot-intent' });
    return { ok: true, events: ['shot-intent'] };
  }

  function placeCue(payload) {
    const x = payload?.x;
    const y = payload?.y;
    if (typeof x !== 'number' || typeof y !== 'number') {
      return {
        ok: false,
        reason: REJECT_REASONS.INVALID_SCHEMA,
        errors: ['place-cue-requires-x-y']
      };
    }
    auth.table = {
      ...auth.table,
      cueBall: { x, y, visible: true }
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

  function endSession() {
    bumpVersion();
    setLifecycle(SESSION_LIFECYCLE.CLOSED);
    bus.emit(SESSION_EVENT_TYPES.SESSION_CLOSED, {});
    return { ok: true, events: ['session-closed'] };
  }

  /**
   * Trusted internal apply of rules evaluation after a prepared settlement proposal.
   * Used by test harness / future 4C — not a player command.
   * @param {object} proposal from prepareSettlementProposal
   */
  function commitSettlementProposal(proposal) {
    if (!proposal || !proposal.nextRulesState) {
      throw new Error('commitSettlementProposal requires proposal');
    }
    auth.rules = structuredCloneSafe(proposal.nextRulesState);
    if (proposal.tablePatch?.rerack) {
      auth.table.tableRackGeneration += 1;
    }
    if (proposal.tablePatch?.cuePlacement) {
      auth.table.cueBall = {
        ...(auth.table.cueBall || {}),
        visible: true,
        ballInHand: true,
        region: proposal.tablePatch.cuePlacement.region
      };
    }
    auth.pendingShotIntent = null;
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

  /**
   * AI / planners: read-only immutable snapshot. Mutation only via dispatch.
   * Independent simulate-on-copy is allowed outside the session (see proposal).
   */
  function readForAi() {
    return getSnapshot();
  }

  return {
    dispatch,
    getSnapshot,
    subscribe: bus.subscribe,
    /** @internal test / future physics bridge */
    _internal: {
      prepareSettlementProposal: (args) => prepareSettlementProposal(args),
      commitSettlementProposal,
      lockSettlementFault,
      getAuthRules: () => structuredCloneSafe(auth.rules),
      getEventLog: () => bus.drainOrdered(),
      readForAi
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
