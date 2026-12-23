/**
 * Phase 3B — outcome-batch validation and RulesState invariants.
 * Invalid batches are rejected (never silently “last-wins” repaired).
 */
import { OUTCOME_TYPES } from './contracts.js';

/** Keys patch-state may modify. Critical transitions use dedicated outcomes. */
export const PATCH_STATE_ALLOWED_KEYS = Object.freeze([
  'consecutiveFouls',
  'threeFoulWarned',
  'phase',
  'call',
  'pushOut',
  'rotation',
  'eight',
  'onePocket',
  'straight',
  'bank',
  'rulesetVersion'
]);

export const PATCH_STATE_FORBIDDEN_KEYS = Object.freeze([
  'shooter',
  'scores',
  'pendingDecision',
  'disciplineId',
  'contractVersion',
  'stateVersion'
]);

/**
 * @typedef {object} ValidationResult
 * @property {boolean} ok
 * @property {string[]} errors
 * @property {object[]} [ordered]
 * @property {string[]} [notes]
 */

/**
 * Validate a batch before apply. Does not mutate inputs.
 * @param {object[]} outcomes
 * @param {object} [opts]
 * @param {import('./contracts.js').RulesState} [opts.state] prior state (for BIH/shooter checks)
 * @returns {ValidationResult}
 */
export function validateOutcomeBatch(outcomes, opts = {}) {
  const errors = [];
  const notes = [];
  const list = Array.isArray(outcomes) ? outcomes : [];

  if (list.some((o) => !o || typeof o.type !== 'string')) {
    errors.push('outcome-missing-type');
  }

  const terminals = list.filter(
    (o) => o?.type === OUTCOME_TYPES.GAME_LOSS || o?.type === OUTCOME_TYPES.RACK_WIN
  );
  if (terminals.length > 1) {
    errors.push('contradictory-terminals');
  }

  const decisions = list.filter((o) => o?.type === OUTCOME_TYPES.REQUEST_DECISION);
  if (decisions.length > 1) {
    errors.push('multiple-pending-decisions');
  }
  for (const d of decisions) {
    if (!d.decision?.id || typeof d.decision.id !== 'string') {
      errors.push('pending-decision-missing-id');
    }
    if (d.decision?.toPlayer !== 1 && d.decision?.toPlayer !== 2) {
      errors.push('pending-decision-invalid-player');
    }
    if (!Array.isArray(d.decision?.options) || d.decision.options.length < 1) {
      errors.push('pending-decision-missing-options');
    }
  }

  const switches = list.filter((o) => o?.type === OUTCOME_TYPES.SWITCH_SHOOTER);
  const continues = list.filter((o) => o?.type === OUTCOME_TYPES.CONTINUE_SHOOTER);
  const pushOffers = list.filter((o) => o?.type === OUTCOME_TYPES.PUSH_OUT_OFFER);

  if (switches.length > 1) {
    const players = new Set(switches.map((o) => o.player));
    if (players.size > 1) errors.push('contradictory-switch-shooter');
    else notes.push('duplicate-switch-shooter-same-player');
  }
  if (continues.length > 1) {
    notes.push('duplicate-continue-shooter');
  }
  if (switches.length > 0 && continues.length > 0) {
    errors.push('contradictory-turn-control');
  }
  if (pushOffers.length > 1) {
    errors.push('multiple-push-out-offers');
  }

  // Terminal + ordinary continuation (switch/continue/push-offer) is invalid unless
  // the batch is decision-gated (decision alone may accompany nothing else critical).
  const hasTerminal = terminals.length === 1;
  const hasTurn = switches.length + continues.length + pushOffers.length > 0;
  if (hasTerminal && hasTurn) {
    errors.push('terminal-with-turn-control');
  }
  if (hasTerminal && decisions.length > 0) {
    errors.push('terminal-with-pending-decision');
  }

  const bih = list.filter((o) => o?.type === OUTCOME_TYPES.BALL_IN_HAND);
  if (bih.length > 1) {
    const players = new Set(bih.map((o) => o.player));
    if (players.size > 1) errors.push('contradictory-ball-in-hand');
  }

  // Ball-in-hand must be assigned to the incoming shooter when a switch is present.
  if (bih.length === 1 && switches.length === 1) {
    if (bih[0].player !== switches[0].player) {
      errors.push('ball-in-hand-unauthorized-player');
    }
  }
  // With continue-shooter, BIH for the other player is invalid.
  if (bih.length === 1 && continues.length === 1 && opts.state) {
    if (bih[0].player !== opts.state.shooter) {
      errors.push('ball-in-hand-unauthorized-player');
    }
  }
  // With switch implied only by BIH + foul (no explicit switch): still require BIH player
  // to be the non-fouling player when a foul names the shooter.
  const fouls = list.filter((o) => o?.type === OUTCOME_TYPES.FOUL);
  if (bih.length === 1 && fouls.length === 1 && switches.length === 1) {
    if (bih[0].player === fouls[0].player) {
      errors.push('ball-in-hand-same-as-fouling-player');
    }
  }

  for (const o of list) {
    if (o?.type !== OUTCOME_TYPES.PATCH_STATE) continue;
    const patch = o.patch || {};
    for (const key of Object.keys(patch)) {
      if (PATCH_STATE_FORBIDDEN_KEYS.includes(key)) {
        errors.push(`patch-state-forbidden:${key}`);
      } else if (!PATCH_STATE_ALLOWED_KEYS.includes(key)) {
        errors.push(`patch-state-unknown:${key}`);
      }
    }
  }

  // Multiple score/owe/spot are allowed (notes only).
  const spots = list.filter((o) => o?.type === OUTCOME_TYPES.SPOT_BALLS);
  if (spots.length > 1) notes.push('multiple-spot-balls');

  return {
    ok: errors.length === 0,
    errors,
    notes
  };
}

/**
 * Post-apply RulesState invariants (lightweight).
 * @param {import('./contracts.js').RulesState} state
 * @returns {string[]}
 */
export function checkRulesStateInvariants(state) {
  const errors = [];
  if (!state || typeof state !== 'object') {
    return ['state-missing'];
  }
  if (state.shooter !== 1 && state.shooter !== 2) errors.push('invalid-shooter');
  if (state.phase !== 'break' && state.phase !== 'play') errors.push('invalid-phase');
  if (state.pendingDecision) {
    if (!state.pendingDecision.id) errors.push('pending-decision-missing-id');
    if (state.pendingDecision.toPlayer !== 1 && state.pendingDecision.toPlayer !== 2) {
      errors.push('pending-decision-invalid-player');
    }
  }
  if (typeof state.stateVersion !== 'number') errors.push('missing-state-version');
  return errors;
}
