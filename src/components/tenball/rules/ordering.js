/**
 * Outcome ordering + conflict validation (Phase 3B).
 *
 * Contradictory authoritative outcomes are **rejected**, not silently repaired.
 * Multiple scoring / spotting / events remain allowed when valid.
 */
import { OUTCOME_TYPES } from './contracts.js';
import { validateOutcomeBatch } from './invariants.js';

export const OUTCOME_PRECEDENCE = Object.freeze({
  [OUTCOME_TYPES.REQUEST_DECISION]: 1,
  [OUTCOME_TYPES.GAME_LOSS]: 2,
  [OUTCOME_TYPES.RACK_WIN]: 2,
  [OUTCOME_TYPES.FOUL]: 3,
  [OUTCOME_TYPES.WARNING]: 4,
  [OUTCOME_TYPES.SCORE_DELTA]: 5,
  [OUTCOME_TYPES.OWE_DELTA]: 5,
  [OUTCOME_TYPES.SPOT_BALLS]: 6,
  [OUTCOME_TYPES.RERACK]: 6,
  [OUTCOME_TYPES.BALL_IN_HAND]: 7,
  [OUTCOME_TYPES.SWITCH_SHOOTER]: 8,
  [OUTCOME_TYPES.CONTINUE_SHOOTER]: 8,
  [OUTCOME_TYPES.PUSH_OUT_OFFER]: 8,
  [OUTCOME_TYPES.PATCH_STATE]: 9,
  [OUTCOME_TYPES.EVENT]: 10
});

/**
 * Sort outcomes by precedence. Stable for equal ranks (original index).
 * @param {object[]} outcomes
 * @returns {object[]}
 */
export function sortOutcomes(outcomes) {
  return outcomes
    .map((outcome, index) => ({ outcome, index }))
    .sort((a, b) => {
      const ra = OUTCOME_PRECEDENCE[a.outcome?.type] ?? 99;
      const rb = OUTCOME_PRECEDENCE[b.outcome?.type] ?? 99;
      if (ra !== rb) return ra - rb;
      return a.index - b.index;
    })
    .map(({ outcome }) => outcome);
}

/**
 * Validate then order a batch.
 * @param {object[]} outcomes
 * @param {{ state?: object }} [opts]
 * @returns {{ ok: true, ordered: object[], notes: string[] } | { ok: false, errors: string[], notes: string[] }}
 */
export function resolveOutcomeConflicts(outcomes, opts = {}) {
  const validation = validateOutcomeBatch(outcomes || [], opts);
  if (!validation.ok) {
    return { ok: false, errors: validation.errors, notes: validation.notes || [] };
  }

  const sorted = sortOutcomes(outcomes || []);
  const notes = [...(validation.notes || [])];

  // Deduplicate identical switch-shooter / continue (same semantics) — only after
  // validation proved they are not contradictory.
  const ordered = [];
  let sawSwitch = false;
  let sawContinue = false;
  let sawPushOffer = false;

  for (const o of sorted) {
    const t = o?.type;
    if (t === OUTCOME_TYPES.SWITCH_SHOOTER) {
      if (sawSwitch) {
        notes.push('collapsed-duplicate-switch-shooter');
        continue;
      }
      sawSwitch = true;
      ordered.push(o);
      continue;
    }
    if (t === OUTCOME_TYPES.CONTINUE_SHOOTER) {
      if (sawContinue) {
        notes.push('collapsed-duplicate-continue-shooter');
        continue;
      }
      sawContinue = true;
      ordered.push(o);
      continue;
    }
    if (t === OUTCOME_TYPES.PUSH_OUT_OFFER) {
      if (sawPushOffer) {
        notes.push('collapsed-duplicate-push-out-offer');
        continue;
      }
      sawPushOffer = true;
      ordered.push(o);
      continue;
    }
    ordered.push(o);
  }

  return { ok: true, ordered, notes };
}

/**
 * @param {object[]} outcomes
 */
export function batchRequiresDecision(outcomes) {
  return outcomes.some((o) => o?.type === OUTCOME_TYPES.REQUEST_DECISION);
}

export class OutcomeBatchError extends Error {
  /**
   * @param {string[]} errors
   * @param {string[]} [notes]
   */
  constructor(errors, notes = []) {
    super(`Invalid rules outcome batch: ${errors.join(', ')}`);
    this.name = 'OutcomeBatchError';
    this.errors = errors;
    this.notes = notes;
  }
}
