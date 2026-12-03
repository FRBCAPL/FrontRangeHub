/**
 * Phase 4C — atomic rules + table settlement from a completed physical shot.
 * Reuses discipline rules modules; does not re-decide fouls/wins.
 */
import { getDisciplineRules } from '../rules/index.js';
import { prepareSettlementProposal } from './settleBoundary.js';
import { applyTablePlacement } from './tablePlacement.js';
import { structuredCloneSafe } from './contracts.js';

export const SETTLE_SHOT_VERSION = '4c.1';

/**
 * Build evaluateShot context from immutable pre-shot capture + current rules.
 * @param {object} args
 * @param {object} [args.ctxOverrides] optional test / host overrides
 */
export function buildShotEvalContext({ rules, preShotContext, physical, ctxOverrides = null }) {
  const preRules = preShotContext?.rulesSnapshot || rules;
  const phase = preShotContext?.rulesPhase ?? preRules?.phase ?? rules?.phase;
  const preBalls = preShotContext?.table?.balls || [];
  const lowestIdAtStrokeStart = lowestLiveObjectId(preBalls);
  const intent = preShotContext?.intent || {};
  const call = intent.call || preRules?.call || rules?.call || { ballId: null, pocketId: null };

  // Only honor a declared push-out while the post-break window is still open.
  // A sticky host chip after accept/return must not force another push-out stroke.
  const pushOutWindow = Boolean(preRules?.pushOut?.available) || Boolean(preRules?.pushOut?.pending);
  const base = {
    isBreakShot: phase === 'break',
    isPushOutStroke: Boolean(intent.isPushOut) && pushOutWindow,
    // Declared safety (Straight Pool CSI 6-11 / 8-Ball pocket safety) from SUBMIT_SHOT_INTENT.
    safetyCalled: Boolean(intent.safetyCalled),
    call: structuredCloneSafe(call),
    lowestIdAtStrokeStart,
    legalObjectIdsAtStrokeStart: preRules?.eight?.legalIdsAtStrokeStart
      || rules?.eight?.legalIdsAtStrokeStart
      || null,
    shooterTargetPocket: preRules?.onePocket?.targets?.[preRules?.shooter]
      || rules?.onePocket?.targets?.[rules?.shooter]
      || null
  };
  if (ctxOverrides && typeof ctxOverrides === 'object') {
    return { ...base, ...ctxOverrides, call: ctxOverrides.call || base.call };
  }
  return base;
}

/**
 * Prepare a complete settlement proposal (rules + placed table) without committing.
 * Timing fields are actual when `timing` collectors are provided by caller.
 *
 * @param {object} args
 * @param {string} args.discipline
 * @param {object} args.rulesState rules at shot start (immutable)
 * @param {object} args.physical PhysicalShotResult
 * @param {object} args.preShotContext
 * @param {object} args.physicsTable post-physics table before placement
 * @param {string} args.shotId
 * @returns {{ ok: true, proposal: object, timings: object } | { ok: false, errors: string[], diagnostic: object, timings: object }}
 */
export function prepareAtomicSettlement({
  discipline,
  rulesState,
  physical,
  preShotContext,
  physicsTable,
  shotId,
  ctxOverrides = null,
  random = undefined
}) {
  const timings = {
    rulesEvalMs: 0,
    prepareMs: 0,
    placementMs: 0
  };
  const errors = [];

  if (!shotId) errors.push('missing-shotId');
  if (!rulesState) errors.push('missing-rulesState');
  if (!physical) errors.push('missing-physical');
  if (!physicsTable) errors.push('missing-physicsTable');
  if (errors.length) {
    return {
      ok: false,
      errors,
      diagnostic: { shotId, stage: 'preconditions' },
      timings
    };
  }

  const mod = getDisciplineRules(discipline);
  const ctx = buildShotEvalContext({
    rules: rulesState,
    preShotContext,
    physical,
    ctxOverrides
  });

  const tRules0 = performance.now();
  let outcomes;
  try {
    outcomes = mod.evaluateShot(rulesState, physical, ctx);
  } catch (err) {
    timings.rulesEvalMs = performance.now() - tRules0;
    return {
      ok: false,
      errors: [`rules-eval-threw:${String(err?.message || err)}`],
      diagnostic: {
        shotId,
        stage: 'rules-eval',
        ctx: structuredCloneSafe(ctx),
        physical: structuredCloneSafe(physical),
        preShotContext: structuredCloneSafe(preShotContext)
      },
      timings
    };
  }
  timings.rulesEvalMs = performance.now() - tRules0;

  const tPrep0 = performance.now();
  const prepared = prepareSettlementProposal({
    rulesState,
    outcomes,
    tableState: physicsTable
  });
  timings.prepareMs = performance.now() - tPrep0;

  if (!prepared.ok) {
    return {
      ok: false,
      errors: prepared.errors || ['prepare-failed'],
      diagnostic: {
        shotId,
        stage: 'prepare',
        notes: prepared.notes || [],
        outcomes: structuredCloneSafe(outcomes),
        ctx: structuredCloneSafe(ctx),
        physical: structuredCloneSafe(physical),
        preShotContext: structuredCloneSafe(preShotContext)
      },
      timings
    };
  }

  const tPlace0 = performance.now();
  const placed = applyTablePlacement({
    table: physicsTable,
    tablePatch: prepared.proposal.tablePatch,
    discipline,
    random
  });
  timings.placementMs = performance.now() - tPlace0;

  if (!placed.ok) {
    return {
      ok: false,
      errors: placed.errors || ['placement-failed'],
      diagnostic: {
        shotId,
        stage: 'placement',
        notes: placed.notes || [],
        tablePatch: structuredCloneSafe(prepared.proposal.tablePatch),
        outcomes: structuredCloneSafe(outcomes),
        ctx: structuredCloneSafe(ctx),
        physical: structuredCloneSafe(physical),
        preShotContext: structuredCloneSafe(preShotContext)
      },
      timings
    };
  }

  const gameTerminal = detectGameTerminal(prepared.proposal.outcomes);

  return {
    ok: true,
    proposal: {
      ...prepared.proposal,
      shotId,
      settleShotVersion: SETTLE_SHOT_VERSION,
      nextTable: placed.table,
      placementNotes: placed.notes || [],
      evalCtx: structuredCloneSafe(ctx),
      gameTerminal
    },
    timings
  };
}

/**
 * @param {object[]} outcomes
 * @returns {{ kind: 'rack-win'|'game-loss', winner?: number, loser?: number, reason?: string } | null}
 */
export function detectGameTerminal(outcomes) {
  for (const o of outcomes || []) {
    if (o.type === 'rack-win') {
      return { kind: 'rack-win', winner: o.winner, reason: o.reason };
    }
    if (o.type === 'game-loss') {
      return {
        kind: 'game-loss',
        loser: o.loser,
        winner: o.loser === 1 ? 2 : 1,
        reason: o.reason
      };
    }
  }
  return null;
}

function lowestLiveObjectId(balls) {
  const ids = (balls || [])
    .filter((b) => typeof b.id === 'number' && !b.pocketed && b.visible !== false)
    .map((b) => b.id)
    .sort((a, b) => a - b);
  return ids.length ? ids[0] : null;
}
