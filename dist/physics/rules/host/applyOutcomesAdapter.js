/**
 * Host / future session boundary for applying rules outcomes.
 * Never re-decides fouls or wins. Presentation hints are not executed here.
 *
 * Phase 3B: also surfaces tableHints for a future atomic rules+table commit (Phase 4).
 */
import { applyOutcomes, tryApplyOutcomes, clearPendingDecision } from '../applyOutcomes.js';
import { structuredCloneSafe } from '../contracts.js';
import { assertSerializable } from '../serialize.js';
import { authorizePlayerDecision } from '../decisions.js';

/**
 * @typedef {object} HostApplyPlan
 * @property {boolean} ok
 * @property {import('../contracts.js').RulesState} [nextRulesState]
 * @property {boolean} [awaitingDecision]
 * @property {import('../contracts.js').PendingDecision|null} [pendingDecision]
 * @property {object[]} [presentationHints]
 * @property {object[]} [tableHints]
 * @property {object[]} [appliedOutcomes]
 * @property {string[]} [notes]
 * @property {string[]} [errors]
 */

/**
 * @param {import('../contracts.js').RulesState} rulesState
 * @param {object[]} outcomes
 * @returns {HostApplyPlan}
 */
export function planApplyOutcomes(rulesState, outcomes) {
  assertSerializable(rulesState, 'rulesState');
  assertSerializable(outcomes, 'outcomes');
  const result = tryApplyOutcomes(rulesState, outcomes);
  if (!result.ok) {
    return { ok: false, errors: result.errors, notes: result.notes || [] };
  }
  return {
    ok: true,
    nextRulesState: result.state,
    awaitingDecision: result.awaitingDecision,
    pendingDecision: result.state.pendingDecision,
    presentationHints: result.presentationHints,
    tableHints: result.tableHints,
    appliedOutcomes: result.applied,
    notes: result.notes
  };
}

/**
 * @param {import('../contracts.js').RulesState} rulesState
 * @param {object[]} followUpOutcomes
 * @returns {HostApplyPlan}
 */
export function planApplyDecision(rulesState, followUpOutcomes) {
  const cleared = clearPendingDecision(rulesState);
  return planApplyOutcomes(cleared, followUpOutcomes);
}

/**
 * Authorize then plan follow-up outcomes for a player decision command.
 * @param {import('../contracts.js').RulesState} rulesState
 * @param {import('../decisions.js').PlayerDecisionCommand} command
 * @param {(decision: object) => object[]} buildFollowUpOutcomes
 * @returns {HostApplyPlan & { authErrors?: string[] }}
 */
export function planAuthorizedDecision(rulesState, command, buildFollowUpOutcomes) {
  const auth = authorizePlayerDecision(rulesState, command);
  if (!auth.ok) {
    return { ok: false, errors: auth.errors, authErrors: auth.errors };
  }
  const followUp = buildFollowUpOutcomes(auth.decision);
  return planApplyDecision(rulesState, followUp);
}

/**
 * @param {import('../contracts.js').RulesState} rulesState
 */
export function snapshotRulesState(rulesState) {
  assertSerializable(rulesState, 'rulesState');
  return structuredCloneSafe(rulesState);
}

export { applyOutcomes, tryApplyOutcomes };
