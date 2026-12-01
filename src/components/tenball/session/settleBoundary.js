/**
 * Phase 4C — atomic settlement transaction boundary.
 * Prepare BOTH rules-state and table-state patches, validate, then commit
 * atomically via the session — or fault with no partial apply.
 */
import { planApplyOutcomes } from '../rules/index.js';
import { structuredCloneSafe } from './contracts.js';

export const SETTLE_BOUNDARY_VERSION = '4c.1';

/**
 * @typedef {object} TablePatchProposal
 * @property {number[]} [spotIds]
 * @property {boolean} [rerack]
 * @property {object} [cuePlacement]
 * @property {object[]} [balls]
 */

/**
 * Prepare a settlement proposal from rules outcomes without committing.
 * Table patches are derived from outcome types (spot/rerack/BIH hints) for validation.
 *
 * @param {object} args
 * @param {object} args.rulesState
 * @param {object[]} args.outcomes
 * @param {object} [args.tableState]
 * @returns {{ ok: true, proposal: object } | { ok: false, errors: string[], notes?: string[] }}
 */
export function prepareSettlementProposal({ rulesState, outcomes, tableState = null }) {
  const plan = planApplyOutcomes(rulesState, outcomes);
  if (!plan.ok) {
    return {
      ok: false,
      errors: [...(plan.errors || ['rules-plan-rejected'])],
      notes: plan.notes || []
    };
  }

  const tablePatch = mergeTablePatch(
    deriveTablePatchFromOutcomes(outcomes),
    plan.tableHints || []
  );
  // Dry-run: ensure proposed table ops are well-formed before any commit.
  const tableCheck = validateTablePatch(tablePatch, tableState);
  if (!tableCheck.ok) {
    return {
      ok: false,
      errors: tableCheck.errors,
      notes: ['table-patch-invalid-before-commit']
    };
  }

  return {
    ok: true,
    proposal: {
      settleBoundaryVersion: SETTLE_BOUNDARY_VERSION,
      nextRulesState: structuredCloneSafe(plan.nextRulesState),
      pendingDecision: plan.pendingDecision
        ? structuredCloneSafe(plan.pendingDecision)
        : null,
      awaitingDecision: Boolean(plan.awaitingDecision),
      tablePatch: structuredCloneSafe(tablePatch),
      tableHints: structuredCloneSafe(plan.tableHints || []),
      presentationHints: structuredCloneSafe(plan.presentationHints || []),
      outcomes: structuredCloneSafe(outcomes)
    }
  };
}

/**
 * Merge outcome-derived patch with plan tableHints (hints win on conflict for region).
 * @param {TablePatchProposal} base
 * @param {object[]} tableHints
 */
export function mergeTablePatch(base, tableHints) {
  const patch = {
    spotIds: [...(base.spotIds || [])],
    rerack: Boolean(base.rerack),
    rerackReason: base.rerackReason || null,
    cuePlacement: base.cuePlacement ? { ...base.cuePlacement } : null
  };
  for (const h of tableHints || []) {
    if (h.kind === 'spot-balls' && Array.isArray(h.ids)) {
      patch.spotIds.push(...h.ids);
    }
    if (h.kind === 'rerack') {
      patch.rerack = true;
      if (h.reason) patch.rerackReason = h.reason;
    }
    if (h.kind === 'ball-in-hand-placement' || h.kind === 'ball-in-hand') {
      patch.cuePlacement = {
        player: h.player,
        region: h.region || 'anywhere'
      };
    }
  }
  patch.spotIds = [...new Set(patch.spotIds)];
  return patch;
}

/**
 * @param {object[]} outcomes
 * @returns {TablePatchProposal}
 */
export function deriveTablePatchFromOutcomes(outcomes) {
  /** @type {TablePatchProposal} */
  const patch = { spotIds: [], rerack: false, rerackReason: null, cuePlacement: null };
  for (const o of outcomes || []) {
    if (o.type === 'spot-balls' && Array.isArray(o.ids)) {
      patch.spotIds.push(...o.ids);
    }
    if (o.type === 'rerack') {
      patch.rerack = true;
      patch.rerackReason = o.reason || patch.rerackReason;
    }
    if (o.type === 'ball-in-hand') {
      patch.cuePlacement = {
        player: o.player,
        region: o.region || 'anywhere'
      };
    }
  }
  patch.spotIds = [...new Set(patch.spotIds)];
  return patch;
}

/**
 * Validate that a table patch can be applied (no partial commit).
 * Phase 4A: structural checks only — live spotting is 4C.
 * @param {TablePatchProposal} patch
 * @param {object|null} tableState
 */
export function validateTablePatch(patch, tableState) {
  const errors = [];
  if (!patch || typeof patch !== 'object') {
    return { ok: false, errors: ['table-patch-missing'] };
  }
  if (patch.spotIds) {
    if (!Array.isArray(patch.spotIds)) errors.push('spotIds-not-array');
    else if (patch.spotIds.some((id) => typeof id !== 'number')) {
      errors.push('spotIds-non-numeric');
    }
  }
  if (patch.rerack && patch.spotIds?.length) {
    // Rerack replaces the table; spotting the same stroke is contradictory.
    errors.push('rerack-with-spot-conflict');
  }
  if (tableState && patch.spotIds?.length) {
    const balls = tableState.balls;
    if (Array.isArray(balls)) {
      for (const id of patch.spotIds) {
        const ball = balls.find((b) => b.id === id);
        // If ball list is present and id is unknown, fail closed.
        if (balls.length > 0 && !ball && id !== undefined) {
          // Allow spotting ids not currently on table list only if empty sentinel.
          // Prefer fail-closed when table claims completeness.
          if (tableState.completeBallList) {
            errors.push(`spot-unknown-ball-${id}`);
          }
        }
      }
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true };
}

export function describeSettleBoundary() {
  return {
    version: SETTLE_BOUNDARY_VERSION,
    steps: [
      'completed-physical-shot',
      'validate-handoff-identity',
      'evaluate-discipline-rules',
      'prepare-rules-and-table-changes',
      'validate-spotting-and-placement',
      'commit-entire-settlement-or-fault',
      'publish-gameplay-events'
    ],
    invariant: 'never commit rules scores without required table ops (e.g. One Pocket spot)',
    exactlyOnce: 'settlement keyed by unique shotId from Phase 4B',
    temporaryBypassRetired: 'CLEAR_SETTLEMENT_HANDOFF',
    /** Retained for Phase 4A test compatibility — settlement is integrated in 4C */
    productionIntegration: 'phase-4c'
  };
}
