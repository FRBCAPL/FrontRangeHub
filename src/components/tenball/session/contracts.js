/**
 * Phase 4A–4D — Game session contracts (browser-independent).
 * No React / DOM / Canvas / networking.
 */
import { structuredCloneSafe } from '../rules/contracts.js';

export const SESSION_CONTRACT_VERSION = '4f.1';

/** @typedef {'nineball'|'tenball'|'eightball'|'onepocket'} ShippingDisciplineId */

export const SESSION_LIFECYCLE = Object.freeze({
  READY: 'ready',
  RACK_ACTIVE: 'rack_active',
  /** Intent accepted; awaiting BEGIN_SHOT */
  INTENT_ACCEPTED: 'intent_accepted',
  /** Physics in progress (incremental or headless) */
  SHOT_IN_FLIGHT: 'shot_in_flight',
  /** Physical complete — preparing/validating atomic settlement */
  AWAITING_SETTLEMENT: 'awaiting_settlement',
  AWAITING_DECISION: 'awaiting_decision',
  /** Game terminal; match may still continue via START_NEXT_GAME */
  GAME_COMPLETE: 'game_complete',
  SETTLEMENT_FAULT: 'settlement_fault',
  SIMULATION_FAULT: 'simulation_fault',
  MATCH_COMPLETE: 'match_complete',
  CLOSED: 'closed'
});

/**
 * Hierarchy (future Straight Pool–safe):
 * session ⊃ match ⊃ game ⊃ tableRack (physical arrangement).
 * A physical rerack must NOT imply game/match reset.
 */
export const PLAY_UNIT = Object.freeze({
  SESSION: 'session',
  MATCH: 'match',
  GAME: 'game',
  TABLE_RACK: 'table_rack'
});

export const COMMAND_TYPES = Object.freeze({
  START_MATCH: 'START_MATCH',
  START_GAME: 'START_GAME',
  /** Host: after GAME_COMPLETE when match not clinched — new gameId, breaker rule */
  START_NEXT_GAME: 'START_NEXT_GAME',
  START_TABLE_RACK: 'START_TABLE_RACK',
  /**
   * Host-authorized physical rerack (same gameId). Does NOT award a game win.
   * resetScores only when explicitly requested — not an implicit match reset.
   */
  RESTART_TABLE_RACK: 'RESTART_TABLE_RACK',
  /**
   * Host-authorized local recovery restart (same as physical rerack policy).
   * Distinct from ACK_* fault acknowledgment — never auto-granted by ACK.
   * Competitive adapters should deny unless tournament rules allow.
   */
  AUTHORIZE_LOCAL_RESTART: 'AUTHORIZE_LOCAL_RESTART',
  /** Player shot intent — NOT a resolved physical strike. */
  SUBMIT_SHOT_INTENT: 'SUBMIT_SHOT_INTENT',
  /** Authority begins physics after intent (resolves strike server-side). */
  BEGIN_SHOT: 'BEGIN_SHOT',
  PLACE_CUE: 'PLACE_CUE',
  SET_CALL: 'SET_CALL',
  RESOLVE_DECISION: 'RESOLVE_DECISION',
  /**
   * Host: clear simulation fault and restore complete pre-shot gameplay state
   * (table, rules, intent, sensors, called-shot).
   * Does NOT authorize rack/game restart.
   */
  ACK_SIMULATION_FAULT: 'ACK_SIMULATION_FAULT',
  /**
   * Host: clear settlement fault and restore pre-shot table + rules.
   * Does NOT authorize rack/game restart.
   */
  ACK_SETTLEMENT_FAULT: 'ACK_SETTLEMENT_FAULT',
  END_SESSION: 'END_SESSION'
});

/** Retired Phase 4B temporary bypass — rejected if dispatched. */
export const RETIRED_COMMAND_TYPES = Object.freeze({
  CLEAR_SETTLEMENT_HANDOFF: 'CLEAR_SETTLEMENT_HANDOFF'
});

export const SESSION_EVENT_TYPES = Object.freeze({
  SESSION_CREATED: 'session-created',
  LIFECYCLE_CHANGED: 'lifecycle-changed',
  COMMAND_ACCEPTED: 'command-accepted',
  COMMAND_REJECTED: 'command-rejected',
  STATE_COMMITTED: 'state-committed',
  DECISION_REQUIRED: 'decision-required',
  DECISION_RESOLVED: 'decision-resolved',
  SHOT_INTENT_RECORDED: 'shot-intent-recorded',
  SHOT_BEGAN: 'shot-began',
  PHYSICS_STEPPED: 'physics-stepped',
  PHYSICAL_SHOT_COMPLETED: 'physical-shot-completed',
  SIMULATION_FAULT: 'simulation-fault',
  SETTLEMENT_HANDOFF_READY: 'settlement-handoff-ready',
  RULES_EVALUATED: 'rules-evaluated',
  SETTLEMENT_COMMITTED: 'settlement-committed',
  SETTLEMENT_FAULT: 'settlement-fault',
  GAME_COMPLETE: 'game-complete',
  MATCH_COMPLETE: 'match-complete',
  GAME_STARTED: 'game-started',
  NEXT_GAME_STARTED: 'next-game-started',
  SESSION_CLOSED: 'session-closed'
});

export const REJECT_REASONS = Object.freeze({
  INVALID_SCHEMA: 'invalid-schema',
  DUPLICATE_COMMAND: 'duplicate-command',
  STALE_STATE_VERSION: 'stale-state-version',
  UNAUTHORIZED_ACTOR: 'unauthorized-actor',
  WRONG_TURN: 'wrong-turn',
  INVALID_LIFECYCLE: 'invalid-lifecycle',
  UNKNOWN_COMMAND: 'unknown-command',
  MISSING_TRUSTED_CONTEXT: 'missing-trusted-context',
  SESSION_CLOSED: 'session-closed',
  NO_PENDING_DECISION: 'no-pending-decision',
  DECISION_MISMATCH: 'decision-mismatch',
  DISCIPLINE_UNSUPPORTED: 'discipline-unsupported',
  SHOT_IN_PROGRESS: 'shot-in-progress',
  NO_SHOT_INTENT: 'no-shot-intent',
  OVERLAPPING_SHOT: 'overlapping-shot',
  DUPLICATE_SETTLEMENT: 'duplicate-settlement',
  STALE_SETTLEMENT: 'stale-settlement',
  INVALID_SETTLEMENT_HANDOFF: 'invalid-settlement-handoff',
  RETIRED_COMMAND: 'retired-command',
  DUPLICATE_DECISION: 'duplicate-decision',
  DUPLICATE_GAME_COMPLETE: 'duplicate-game-complete',
  MATCH_ALREADY_COMPLETE: 'match-already-complete',
  RESTART_NOT_AUTHORIZED: 'restart-not-authorized',
  STALE_GAME: 'stale-game',
  STALE_MATCH: 'stale-match'
});

/**
 * @typedef {object} CommandEnvelope
 * @property {string} commandId
 * @property {string} type
 * @property {number} expectedStateVersion
 * @property {object} [payload]
 */

/**
 * Trusted execution context — supplied by adapter, NEVER trusted from client payload.
 * @typedef {object} DispatchContext
 * @property {string|number} actorId
 * @property {'local'|'ai'|'test'|'server'} [adapter]
 * @property {boolean} [allowSystem]
 */

/**
 * Shot intent (player) vs resolved strike (authority policy → physics).
 * @typedef {object} ShotIntent
 * @property {number} angle
 * @property {number} power
 * @property {{ x: number, y: number }} [spin]
 * @property {number|null} [timingOffset]
 * @property {{ ballId: number|null, pocketId: string|null }} [call]
 */

/**
 * @typedef {object} ResolvedPhysicalStrike
 * @property {number} vx
 * @property {number} vy
 * @property {object} [spin]
 * @property {string} policyVersion
 * @property {string} [seedRef]
 */

/**
 * @param {Partial<CommandEnvelope>} partial
 * @returns {CommandEnvelope}
 */
export function createCommandEnvelope(partial = {}) {
  if (!partial.commandId || typeof partial.commandId !== 'string') {
    throw new Error('createCommandEnvelope requires commandId string');
  }
  if (!partial.type || typeof partial.type !== 'string') {
    throw new Error('createCommandEnvelope requires type string');
  }
  if (typeof partial.expectedStateVersion !== 'number' || !Number.isFinite(partial.expectedStateVersion)) {
    throw new Error('createCommandEnvelope requires expectedStateVersion number');
  }
  return {
    commandId: partial.commandId,
    type: partial.type,
    expectedStateVersion: partial.expectedStateVersion,
    payload: partial.payload && typeof partial.payload === 'object'
      ? structuredCloneSafe(partial.payload)
      : {}
  };
}

/**
 * Deep-freeze a clone for immutable snapshots/events.
 * @param {unknown} value
 */
export function immutableClone(value) {
  const clone = structuredCloneSafe(value);
  deepFreeze(clone);
  return clone;
}

function deepFreeze(obj) {
  if (obj == null || typeof obj !== 'object') return obj;
  if (Object.isFrozen(obj)) return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    const child = obj[key];
    if (child && typeof child === 'object' && !Object.isFrozen(child)) {
      deepFreeze(child);
    }
  }
  return obj;
}

export { structuredCloneSafe };
