/**
 * Pending-decision identity and authorization (Phase 3B).
 * Full network validation waits for Phase 4 / multiplayer; contracts are ready now.
 */
import { structuredCloneSafe } from './contracts.js';

let decisionSeq = 0;

/**
 * Create a unique decision id (Node + browser).
 * @param {import('./contracts.js').RulesState} state
 */
export function createDecisionId(state) {
  decisionSeq += 1;
  const ver = state?.stateVersion ?? 0;
  const rand = Math.random().toString(36).slice(2, 8);
  return `dec-v${ver}-${decisionSeq}-${rand}`;
}

/**
 * Reset sequence (tests only).
 */
export function resetDecisionSeqForTests() {
  decisionSeq = 0;
}

/**
 * @typedef {object} PlayerDecisionCommand
 * @property {string} type  e.g. 'resolveDecision'
 * @property {string} decisionId
 * @property {1|2|string} actorId  player seat or opaque id
 * @property {string} option
 * @property {number} [expectedStateVersion]
 * @property {object} [payload]
 */

/**
 * Authorize a decision response against current RulesState.
 * Rejects stale, duplicate, unauthorized, and unknown options.
 *
 * @param {import('./contracts.js').RulesState} state
 * @param {PlayerDecisionCommand} command
 * @returns {{ ok: boolean, errors: string[], decision?: object }}
 */
export function authorizePlayerDecision(state, command) {
  const errors = [];
  const pending = state?.pendingDecision;
  if (!pending) {
    errors.push('no-pending-decision');
    return { ok: false, errors };
  }
  if (!command || command.type !== 'resolveDecision') {
    errors.push('invalid-command-type');
  }
  if (!command?.decisionId || command.decisionId !== pending.id) {
    errors.push('decision-id-mismatch');
  }
  if (
    command?.expectedStateVersion != null
    && command.expectedStateVersion !== state.stateVersion
  ) {
    errors.push('stale-state-version');
  }
  const actorSeat = normalizeActorSeat(command?.actorId);
  if (actorSeat == null) {
    errors.push('unauthorized-actor');
  } else if (actorSeat !== pending.toPlayer) {
    errors.push('unauthorized-actor');
  }
  if (!pending.options?.includes(command?.option)) {
    errors.push('invalid-option');
  }
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    errors: [],
    decision: {
      kind: pending.kind,
      choice: command.option,
      decisionId: pending.id,
      actorId: actorSeat,
      payload: command.payload ? structuredCloneSafe(command.payload) : undefined
    }
  };
}

function normalizeActorSeat(actorId) {
  if (actorId === 1 || actorId === '1' || actorId === 'player-1') return 1;
  if (actorId === 2 || actorId === '2' || actorId === 'player-2') return 2;
  return null;
}
