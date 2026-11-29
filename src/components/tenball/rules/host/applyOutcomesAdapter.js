/**
 * Host / future session boundary for applying rules outcomes.
 *
 * Rules produce outcomes; this adapter never re-decides fouls or wins.
 * Presentation (tips, splash, audio) is returned as hints — not executed here.
 *
 * Phase 4 session controller should call the same pure applyOutcomes() path;
 * React host is replaceable without changing rules modules.
 */
import { applyOutcomes, clearPendingDecision } from '../applyOutcomes.js';
import { structuredCloneSafe } from '../contracts.js';
import { assertSerializable } from '../serialize.js';

/**
 * @typedef {object} HostApplyPlan
 * @property {import('../contracts.js').RulesState} nextRulesState
 * @property {boolean} awaitingDecision
 * @property {import('../contracts.js').PendingDecision|null} pendingDecision
 * @property {object[]} presentationHints
 * @property {object[]} appliedOutcomes
 * @property {string[]} notes
 */

/**
 * Build an authoritative application plan from a rules outcome batch.
 * Pure: no React setters, no audio, no network.
 *
 * @param {import('../contracts.js').RulesState} rulesState
 * @param {object[]} outcomes
 * @returns {HostApplyPlan}
 */
export function planApplyOutcomes(rulesState, outcomes) {
  assertSerializable(rulesState, 'rulesState');
  assertSerializable(outcomes, 'outcomes');
  const result = applyOutcomes(rulesState, outcomes);
  return {
    nextRulesState: result.state,
    awaitingDecision: result.awaitingDecision,
    pendingDecision: result.state.pendingDecision,
    presentationHints: result.presentationHints,
    appliedOutcomes: result.applied,
    notes: result.notes
  };
}

/**
 * After the authorized player answers a pending decision, clear the pending
 * slot then apply the follow-up outcomes from rules.applyDecision (3B+).
 *
 * @param {import('../contracts.js').RulesState} rulesState
 * @param {object[]} followUpOutcomes
 * @returns {HostApplyPlan}
 */
export function planApplyDecision(rulesState, followUpOutcomes) {
  const cleared = clearPendingDecision(rulesState);
  return planApplyOutcomes(cleared, followUpOutcomes);
}

/**
 * Snapshot suitable for restore / reconnect (serializable).
 * @param {import('../contracts.js').RulesState} rulesState
 */
export function snapshotRulesState(rulesState) {
  assertSerializable(rulesState, 'rulesState');
  return structuredCloneSafe(rulesState);
}
