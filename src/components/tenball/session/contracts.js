/**
 * Phase 4A — Game session contracts (browser-independent).
 * No React / DOM / Canvas / networking.
 */
import { structuredCloneSafe } from '../rules/contracts.js';

export const SESSION_CONTRACT_VERSION = '4a.1';

/** @typedef {'nineball'|'tenball'|'eightball'|'onepocket'} ShippingDisciplineId */

export const SESSION_LIFECYCLE = Object.freeze({
  READY: 'ready',
  RACK_ACTIVE: 'rack_active',
  AWAITING_DECISION: 'awaiting_decision',
  SETTLEMENT_FAULT: 'settlement_fault',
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
  START_TABLE_RACK: 'START_TABLE_RACK',
  RESTART_TABLE_RACK: 'RESTART_TABLE_RACK',
  /** Player shot intent — NOT a resolved physical strike. */
  SUBMIT_SHOT_INTENT: 'SUBMIT_SHOT_INTENT',
  PLACE_CUE: 'PLACE_CUE',
  SET_CALL: 'SET_CALL',
  RESOLVE_DECISION: 'RESOLVE_DECISION',
  END_SESSION: 'END_SESSION'
});

/** Test-only — never a player command. See testHarness.js. */
export const TEST_ONLY_INJECT_PHYSICAL = 'TEST_ONLY_INJECT_PHYSICAL';

export const SESSION_EVENT_TYPES = Object.freeze({
  SESSION_CREATED: 'session-created',
  LIFECYCLE_CHANGED: 'lifecycle-changed',
  COMMAND_ACCEPTED: 'command-accepted',
  COMMAND_REJECTED: 'command-rejected',
  STATE_COMMITTED: 'state-committed',
  DECISION_REQUIRED: 'decision-required',
  DECISION_RESOLVED: 'decision-resolved',
  SHOT_INTENT_RECORDED: 'shot-intent-recorded',
  RULES_EVALUATED: 'rules-evaluated',
  SETTLEMENT_FAULT: 'settlement-fault',
  MATCH_COMPLETE: 'match-complete',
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
  DISCIPLINE_UNSUPPORTED: 'discipline-unsupported'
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
