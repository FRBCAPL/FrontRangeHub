/**
 * Command envelope validation + trusted-actor authorization.
 * Rejected commands must not mutate authoritative state (caller enforces).
 */
import {
  COMMAND_TYPES,
  RETIRED_COMMAND_TYPES,
  REJECT_REASONS,
  SESSION_LIFECYCLE,
  createCommandEnvelope
} from './contracts.js';

const PLAYER_COMMANDS = new Set([
  COMMAND_TYPES.SUBMIT_SHOT_INTENT,
  COMMAND_TYPES.BEGIN_SHOT,
  COMMAND_TYPES.PLACE_CUE,
  COMMAND_TYPES.SET_CALL,
  COMMAND_TYPES.RESOLVE_DECISION
]);

const HOST_COMMANDS = new Set([
  COMMAND_TYPES.START_MATCH,
  COMMAND_TYPES.START_GAME,
  COMMAND_TYPES.START_NEXT_GAME,
  COMMAND_TYPES.START_TABLE_RACK,
  COMMAND_TYPES.RESTART_TABLE_RACK,
  COMMAND_TYPES.AUTHORIZE_LOCAL_RESTART,
  COMMAND_TYPES.ACK_SIMULATION_FAULT,
  COMMAND_TYPES.ACK_SETTLEMENT_FAULT
]);

const BLOCKED_DURING_FLIGHT = new Set([
  COMMAND_TYPES.SUBMIT_SHOT_INTENT,
  COMMAND_TYPES.BEGIN_SHOT,
  COMMAND_TYPES.PLACE_CUE,
  COMMAND_TYPES.SET_CALL,
  COMMAND_TYPES.RESOLVE_DECISION,
  COMMAND_TYPES.START_TABLE_RACK,
  COMMAND_TYPES.RESTART_TABLE_RACK,
  COMMAND_TYPES.START_GAME
]);

/**
 * @param {unknown} command
 */
export function validateCommandEnvelope(command) {
  const errors = [];
  if (!command || typeof command !== 'object') {
    return {
      ok: false,
      reason: REJECT_REASONS.INVALID_SCHEMA,
      errors: ['command-not-object']
    };
  }
  if (typeof command.commandId !== 'string' || !command.commandId) {
    errors.push('missing-commandId');
  }
  if (typeof command.type !== 'string' || !command.type) {
    errors.push('missing-type');
  }
  if (typeof command.expectedStateVersion !== 'number'
    || !Number.isFinite(command.expectedStateVersion)) {
    errors.push('missing-expectedStateVersion');
  }
  if (command.payload != null && typeof command.payload !== 'object') {
    errors.push('payload-not-object');
  }
  if (Object.prototype.hasOwnProperty.call(command, 'actorId')) {
    errors.push('actorId-must-not-be-in-command');
  }
  if (Object.prototype.hasOwnProperty.call(command, 'playerId')) {
    errors.push('playerId-must-not-be-in-command-root');
  }
  if (errors.length) {
    return { ok: false, reason: REJECT_REASONS.INVALID_SCHEMA, errors };
  }
  try {
    const normalized = createCommandEnvelope({
      commandId: command.commandId,
      type: command.type,
      expectedStateVersion: command.expectedStateVersion,
      payload: command.payload || {}
    });
    return { ok: true, command: normalized };
  } catch (err) {
    return {
      ok: false,
      reason: REJECT_REASONS.INVALID_SCHEMA,
      errors: [String(err?.message || err)]
    };
  }
}

/**
 * @param {object} args
 */
export function authorizeCommand({ command, context, sessionState, seenCommandIds }) {
  if (!context || context.actorId == null || context.actorId === '') {
    return {
      ok: false,
      reason: REJECT_REASONS.MISSING_TRUSTED_CONTEXT,
      errors: ['trusted-actorId-required']
    };
  }

  if (sessionState.lifecycle === SESSION_LIFECYCLE.CLOSED) {
    return {
      ok: false,
      reason: REJECT_REASONS.SESSION_CLOSED,
      errors: ['session-closed']
    };
  }

  if (seenCommandIds.has(command.commandId)) {
    return {
      ok: false,
      reason: REJECT_REASONS.DUPLICATE_COMMAND,
      errors: ['duplicate-commandId']
    };
  }

  if (command.expectedStateVersion !== sessionState.stateVersion) {
    return {
      ok: false,
      reason: REJECT_REASONS.STALE_STATE_VERSION,
      errors: [
        `expected-${command.expectedStateVersion}`,
        `actual-${sessionState.stateVersion}`
      ]
    };
  }

  if (Object.values(RETIRED_COMMAND_TYPES).includes(command.type)) {
    return {
      ok: false,
      reason: REJECT_REASONS.RETIRED_COMMAND,
      errors: [`retired-${command.type}`, 'use-atomic-settlement-or-ack-settlement-fault']
    };
  }

  const known = Object.values(COMMAND_TYPES);
  if (!known.includes(command.type)) {
    return {
      ok: false,
      reason: REJECT_REASONS.UNKNOWN_COMMAND,
      errors: [`unknown-type-${command.type}`]
    };
  }

  const lifecycle = sessionState.lifecycle;
  const type = command.type;
  const actor = String(context.actorId);
  const isHost = isTrustedHost(sessionState, context);

  // Overlapping physical execution / await settlement
  if (
    (lifecycle === SESSION_LIFECYCLE.SHOT_IN_FLIGHT
      || lifecycle === SESSION_LIFECYCLE.AWAITING_SETTLEMENT)
    && BLOCKED_DURING_FLIGHT.has(type)
  ) {
    return {
      ok: false,
      reason: REJECT_REASONS.SHOT_IN_PROGRESS,
      errors: [`lifecycle-${lifecycle}`, `command-${type}`]
    };
  }

  if (lifecycle === SESSION_LIFECYCLE.SIMULATION_FAULT
    && type !== COMMAND_TYPES.ACK_SIMULATION_FAULT
    && type !== COMMAND_TYPES.END_SESSION
    && type !== COMMAND_TYPES.RESTART_TABLE_RACK) {
    return invalidLifecycle(lifecycle, type);
  }

  if (lifecycle === SESSION_LIFECYCLE.SETTLEMENT_FAULT
    && type !== COMMAND_TYPES.ACK_SETTLEMENT_FAULT
    && type !== COMMAND_TYPES.END_SESSION
    && type !== COMMAND_TYPES.RESTART_TABLE_RACK
    && type !== COMMAND_TYPES.START_GAME) {
    return invalidLifecycle(lifecycle, type);
  }

  if (type === COMMAND_TYPES.START_MATCH) {
    if (lifecycle !== SESSION_LIFECYCLE.READY
      && lifecycle !== SESSION_LIFECYCLE.MATCH_COMPLETE) {
      return invalidLifecycle(lifecycle, type);
    }
    if (!isHost) return unauthorized('host-required-for-start-match');
  } else if (type === COMMAND_TYPES.START_NEXT_GAME) {
    if (lifecycle !== SESSION_LIFECYCLE.GAME_COMPLETE) {
      return invalidLifecycle(lifecycle, type);
    }
    if (sessionState.match?.complete) {
      return {
        ok: false,
        reason: REJECT_REASONS.MATCH_ALREADY_COMPLETE,
        errors: ['match-already-complete']
      };
    }
    if (!isHost) return unauthorized('host-required');
  } else if (type === COMMAND_TYPES.END_SESSION) {
    if (!isHost && !isListedPlayer(sessionState, actor)) {
      return unauthorized('end-session-unauthorized');
    }
  } else if (type === COMMAND_TYPES.ACK_SIMULATION_FAULT) {
    if (lifecycle !== SESSION_LIFECYCLE.SIMULATION_FAULT) {
      return invalidLifecycle(lifecycle, type);
    }
    if (!isHost) return unauthorized('host-required');
  } else if (type === COMMAND_TYPES.ACK_SETTLEMENT_FAULT) {
    if (lifecycle !== SESSION_LIFECYCLE.SETTLEMENT_FAULT) {
      return invalidLifecycle(lifecycle, type);
    }
    if (!isHost) return unauthorized('host-required');
  } else if (
    type === COMMAND_TYPES.RESTART_TABLE_RACK
    || type === COMMAND_TYPES.AUTHORIZE_LOCAL_RESTART
  ) {
    if (lifecycle === SESSION_LIFECYCLE.READY
      || lifecycle === SESSION_LIFECYCLE.CLOSED
      || lifecycle === SESSION_LIFECYCLE.SHOT_IN_FLIGHT
      || lifecycle === SESSION_LIFECYCLE.AWAITING_SETTLEMENT
      || lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE) {
      return invalidLifecycle(lifecycle, type);
    }
    if (!isHost) return unauthorized('host-required');
    if (sessionState.recoveryPolicy?.allowHostRestart === false) {
      return {
        ok: false,
        reason: REJECT_REASONS.RESTART_NOT_AUTHORIZED,
        errors: ['host-restart-disabled']
      };
    }
  } else if (HOST_COMMANDS.has(type)) {
    if (lifecycle === SESSION_LIFECYCLE.READY || lifecycle === SESSION_LIFECYCLE.CLOSED) {
      return invalidLifecycle(lifecycle, type);
    }
    if (lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE
      && type !== COMMAND_TYPES.START_MATCH) {
      return invalidLifecycle(lifecycle, type);
    }
    if (!isHost) return unauthorized('host-required');
  } else if (PLAYER_COMMANDS.has(type)) {
    if (lifecycle === SESSION_LIFECYCLE.SETTLEMENT_FAULT
      || lifecycle === SESSION_LIFECYCLE.GAME_COMPLETE
      || lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE) {
      return invalidLifecycle(lifecycle, type);
    }

    if (type === COMMAND_TYPES.SUBMIT_SHOT_INTENT) {
      if (lifecycle !== SESSION_LIFECYCLE.RACK_ACTIVE
        && lifecycle !== SESSION_LIFECYCLE.INTENT_ACCEPTED) {
        return invalidLifecycle(lifecycle, type);
      }
    } else if (type === COMMAND_TYPES.BEGIN_SHOT) {
      if (lifecycle !== SESSION_LIFECYCLE.INTENT_ACCEPTED) {
        return {
          ok: false,
          reason: REJECT_REASONS.NO_SHOT_INTENT,
          errors: [`lifecycle-${lifecycle}`]
        };
      }
    } else if (type === COMMAND_TYPES.RESOLVE_DECISION) {
      if (lifecycle !== SESSION_LIFECYCLE.AWAITING_DECISION) {
        return invalidLifecycle(lifecycle, type);
      }
    } else if (
      lifecycle !== SESSION_LIFECYCLE.RACK_ACTIVE
      && lifecycle !== SESSION_LIFECYCLE.INTENT_ACCEPTED
    ) {
      return invalidLifecycle(lifecycle, type);
    }

    if (type === COMMAND_TYPES.RESOLVE_DECISION) {
      const pending = sessionState.rules?.pendingDecision;
      if (!pending) {
        return {
          ok: false,
          reason: REJECT_REASONS.NO_PENDING_DECISION,
          errors: ['no-pending-decision']
        };
      }
      if (!actorMatchesSeat(sessionState, actor, pending.toPlayer)) {
        return unauthorized('decision-wrong-actor');
      }
      const option = command.payload?.option;
      const decisionId = command.payload?.decisionId;
      if (decisionId != null && pending.id != null && decisionId !== pending.id) {
        return {
          ok: false,
          reason: REJECT_REASONS.DECISION_MISMATCH,
          errors: ['stale-decisionId']
        };
      }
      if (option != null && Array.isArray(pending.options)
        && pending.options.length > 0
        && !pending.options.includes(option)) {
        return {
          ok: false,
          reason: REJECT_REASONS.DECISION_MISMATCH,
          errors: ['invalid-decision-option']
        };
      }
    } else {
      const shooter = sessionState.rules?.shooter;
      if (!actorMatchesSeat(sessionState, actor, shooter)) {
        return {
          ok: false,
          reason: REJECT_REASONS.WRONG_TURN,
          errors: [`actor-${actor}`, `shooter-${shooter}`]
        };
      }
    }
  }

  return { ok: true };
}

function isTrustedHost(sessionState, context) {
  if (context.allowSystem) return true;
  const actor = String(context.actorId);
  const hosts = (sessionState.systemActorIds || ['system', 'host', 'test-harness'])
    .map(String);
  return hosts.includes(actor);
}

function isListedPlayer(sessionState, actorId) {
  return (sessionState.players || []).some((p) => String(p.id) === String(actorId));
}

function actorMatchesSeat(sessionState, actorId, seat) {
  if (seat == null) return false;
  if (String(actorId) === String(seat)) return true;
  const players = sessionState.players || [];
  const p = players.find((pl) => String(pl.id) === String(actorId));
  if (p && Number(p.seat) === Number(seat)) return true;
  return false;
}

function unauthorized(code) {
  return {
    ok: false,
    reason: REJECT_REASONS.UNAUTHORIZED_ACTOR,
    errors: [code]
  };
}

function invalidLifecycle(lifecycle, type) {
  return {
    ok: false,
    reason: REJECT_REASONS.INVALID_LIFECYCLE,
    errors: [`lifecycle-${lifecycle}`, `command-${type}`]
  };
}
