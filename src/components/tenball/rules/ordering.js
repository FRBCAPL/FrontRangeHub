/**
 * Outcome ordering, precedence, and conflict resolution for Phase 3A.
 *
 * Guarantees:
 * - Explicit ordering so fouls, scoring, spotting, and wins do not race.
 * - Related authoritative transitions are applied atomically by applyOutcomes.
 *
 * Precedence (lower rank applied first within a sorted batch):
 * 1. request-decision — shot may not fully resolve; halt further play outcomes
 * 2. game-loss / rack-win — terminal
 * 3. foul
 * 4. warning
 * 5. score-delta / owe-delta
 * 6. spot-balls / rerack
 * 7. ball-in-hand
 * 8. switch-shooter / continue-shooter / push-out-offer
 * 9. patch-state
 * 10. event (informational; never authoritative alone)
 */

import { OUTCOME_TYPES } from './contracts.js';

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
 * Conflict resolution policy for a single shot batch.
 * - At most one terminal outcome (game-loss or rack-win); first by precedence/order wins.
 * - At most one pending request-decision; first wins; remaining decisions dropped.
 * - switch-shooter and continue-shooter: last turn-control outcome wins.
 * - Multiple score/owe deltas are all kept (Straight / One Pocket).
 * - Events are all kept.
 *
 * @param {object[]} outcomes
 * @returns {{ ordered: object[], notes: string[] }}
 */
export function resolveOutcomeConflicts(outcomes) {
  const notes = [];
  const sorted = sortOutcomes(outcomes);
  const ordered = [];
  let sawTerminal = false;
  let sawDecision = false;
  let lastTurnControl = null;

  for (const o of sorted) {
    const t = o?.type;
    if (t === OUTCOME_TYPES.REQUEST_DECISION) {
      if (sawDecision) {
        notes.push('dropped-extra-request-decision');
        continue;
      }
      sawDecision = true;
      ordered.push(o);
      continue;
    }
    if (t === OUTCOME_TYPES.GAME_LOSS || t === OUTCOME_TYPES.RACK_WIN) {
      if (sawTerminal) {
        notes.push('dropped-extra-terminal');
        continue;
      }
      sawTerminal = true;
      ordered.push(o);
      continue;
    }
    if (
      t === OUTCOME_TYPES.SWITCH_SHOOTER
      || t === OUTCOME_TYPES.CONTINUE_SHOOTER
      || t === OUTCOME_TYPES.PUSH_OUT_OFFER
    ) {
      lastTurnControl = o;
      continue;
    }
    ordered.push(o);
  }

  if (lastTurnControl) ordered.push(lastTurnControl);

  // If a pending decision is required, turn-control may still be recorded but
  // play must not continue until the decision is resolved (session/host duty).
  return { ordered, notes };
}

/**
 * True when the batch leaves the game awaiting an authorized player response.
 * @param {object[]} outcomes
 */
export function batchRequiresDecision(outcomes) {
  return outcomes.some((o) => o?.type === OUTCOME_TYPES.REQUEST_DECISION);
}
