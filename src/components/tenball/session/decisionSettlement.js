/**
 * Phase 4D — atomic pending-decision settlement (rules + table).
 * Reuses discipline applyDecision; does not re-decide outcomes.
 */
import { planAuthorizedDecision } from '../rules/index.js';
import {
  deriveTablePatchFromOutcomes,
  mergeTablePatch,
  validateTablePatch
} from './settleBoundary.js';
import { applyTablePlacement } from './tablePlacement.js';
import { structuredCloneSafe } from './contracts.js';
import { detectGameTerminal } from './settleShot.js';

export const DECISION_SETTLEMENT_VERSION = '4d.1';

/**
 * Prepare atomic decision resolution without committing.
 */
export function prepareDecisionSettlement({
  rulesState,
  table,
  discipline,
  command,
  applyDecision,
  resolutionId = null,
  random = undefined
}) {
  const timings = { prepareMs: 0, placementMs: 0 };
  const t0 = performance.now();

  if (!rulesState?.pendingDecision) {
    return { ok: false, errors: ['no-pending-decision'], timings };
  }

  const decisionId = command?.decisionId ?? rulesState.pendingDecision.id;
  const plan = planAuthorizedDecision(
    rulesState,
    {
      type: 'resolveDecision',
      decisionId,
      actorId: command?.actorId ?? rulesState.pendingDecision.toPlayer,
      option: command?.option,
      expectedStateVersion: command?.expectedStateVersion ?? rulesState.stateVersion,
      payload: command?.payload
    },
    (decision) => applyDecision(rulesState, {
      ...decision,
      payload: {
        ...(rulesState.pendingDecision.payload || {}),
        ...(command?.payload || {}),
        ...(decision.payload || {})
      }
    })
  );

  timings.prepareMs = performance.now() - t0;
  if (!plan.ok) {
    return {
      ok: false,
      errors: plan.errors || plan.authErrors || ['decision-plan-failed'],
      timings
    };
  }

  const outcomes = plan.appliedOutcomes || [];
  const tablePatch = mergeTablePatch(
    deriveTablePatchFromOutcomes(outcomes),
    plan.tableHints || []
  );
  const tableCheck = validateTablePatch(tablePatch, table);
  if (!tableCheck.ok) {
    return {
      ok: false,
      errors: tableCheck.errors,
      timings,
      diagnostic: { stage: 'decision-table-validate', tablePatch }
    };
  }

  const tPlace = performance.now();
  const placed = applyTablePlacement({ table, tablePatch, discipline, random });
  timings.placementMs = performance.now() - tPlace;
  if (!placed.ok) {
    return {
      ok: false,
      errors: placed.errors || ['decision-placement-failed'],
      timings,
      diagnostic: { stage: 'decision-placement', tablePatch }
    };
  }

  return {
    ok: true,
    proposal: {
      decisionSettlementVersion: DECISION_SETTLEMENT_VERSION,
      resolutionId: resolutionId || decisionId,
      decisionId,
      option: command?.option ?? null,
      nextRulesState: structuredCloneSafe(plan.nextRulesState),
      pendingDecision: plan.nextRulesState?.pendingDecision
        ? structuredCloneSafe(plan.nextRulesState.pendingDecision)
        : null,
      tablePatch: structuredCloneSafe(tablePatch),
      nextTable: placed.table,
      outcomes: structuredCloneSafe(outcomes),
      gameTerminal: detectGameTerminal(outcomes),
      presentationHints: structuredCloneSafe(plan.presentationHints || [])
    },
    timings
  };
}
