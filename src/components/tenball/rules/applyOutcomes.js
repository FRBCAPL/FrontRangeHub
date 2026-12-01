/**
 * Pure atomic applicator: RulesState + RulesOutcome[] → next RulesState.
 * Rejects invalid batches (OutcomeBatchError). Does not mutate inputs.
 */
import { OUTCOME_TYPES, structuredCloneSafe } from './contracts.js';
import {
  resolveOutcomeConflicts,
  batchRequiresDecision,
  OutcomeBatchError
} from './ordering.js';
import { checkRulesStateInvariants, PATCH_STATE_ALLOWED_KEYS } from './invariants.js';

/**
 * @typedef {object} ApplyResult
 * @property {true} ok
 * @property {import('./contracts.js').RulesState} state
 * @property {object[]} applied
 * @property {string[]} notes
 * @property {boolean} awaitingDecision
 * @property {object[]} presentationHints
 * @property {object[]} tableHints  physical-table intents for future atomic session commit
 */

/**
 * Apply a batch of outcomes atomically to rules state.
 * @param {import('./contracts.js').RulesState} state
 * @param {object[]} outcomes
 * @returns {ApplyResult}
 */
export function applyOutcomes(state, outcomes) {
  const resolved = resolveOutcomeConflicts(outcomes || [], { state });
  if (!resolved.ok) {
    throw new OutcomeBatchError(resolved.errors, resolved.notes);
  }
  const { ordered, notes } = resolved;
  const next = structuredCloneSafe(state);
  if (typeof next.stateVersion !== 'number') next.stateVersion = 0;
  const presentationHints = [];
  /** @type {object[]} */
  const tableHints = [];

  for (const o of ordered) {
    switch (o.type) {
      case OUTCOME_TYPES.PATCH_STATE: {
        const patch = o.patch || {};
        for (const key of Object.keys(patch)) {
          if (!PATCH_STATE_ALLOWED_KEYS.includes(key)) continue;
          next[key] = structuredCloneSafe(patch[key]);
        }
        break;
      }
      case OUTCOME_TYPES.SCORE_DELTA: {
        const p = o.player;
        next.scores = { ...next.scores, [p]: (next.scores[p] || 0) + (o.delta || 0) };
        break;
      }
      case OUTCOME_TYPES.OWE_DELTA: {
        if (!next.onePocket) next.onePocket = { owed: { 1: 0, 2: 0 } };
        if (!next.onePocket.owed) next.onePocket.owed = { 1: 0, 2: 0 };
        const p = o.player;
        next.onePocket = {
          ...next.onePocket,
          owed: {
            ...next.onePocket.owed,
            [p]: (next.onePocket.owed[p] || 0) + (o.delta || 0)
          }
        };
        break;
      }
      case OUTCOME_TYPES.FOUL: {
        presentationHints.push({
          kind: 'foul',
          code: o.code,
          player: o.player,
          detail: o.detail
        });
        break;
      }
      case OUTCOME_TYPES.WARNING: {
        if (o.code === 'three-foul-warning' && o.player) {
          next.threeFoulWarned = { ...next.threeFoulWarned, [o.player]: true };
        }
        presentationHints.push({
          kind: 'warning',
          code: o.code,
          player: o.player,
          detail: o.detail
        });
        break;
      }
      case OUTCOME_TYPES.SWITCH_SHOOTER: {
        next.shooter = o.player;
        break;
      }
      case OUTCOME_TYPES.CONTINUE_SHOOTER: {
        break;
      }
      case OUTCOME_TYPES.BALL_IN_HAND: {
        next.pushOut = { ...(next.pushOut || {}), available: next.pushOut?.available ?? false };
        presentationHints.push({
          kind: 'ball-in-hand',
          player: o.player,
          region: o.region || 'anywhere'
        });
        tableHints.push({
          kind: 'ball-in-hand-placement',
          player: o.player,
          region: o.region || 'anywhere'
        });
        break;
      }
      case OUTCOME_TYPES.PUSH_OUT_OFFER: {
        next.pushOut = { ...(next.pushOut || {}), available: true, pending: false };
        presentationHints.push({ kind: 'push-out-offer', player: o.player });
        break;
      }
      case OUTCOME_TYPES.REQUEST_DECISION: {
        next.pendingDecision = {
          kind: o.decision.kind,
          toPlayer: o.decision.toPlayer,
          options: [...o.decision.options],
          payload: o.decision.payload ? { ...o.decision.payload } : undefined,
          id: o.decision.id
        };
        break;
      }
      case OUTCOME_TYPES.GAME_LOSS: {
        presentationHints.push({ kind: 'game-loss', loser: o.loser, reason: o.reason });
        next.pendingDecision = null;
        break;
      }
      case OUTCOME_TYPES.RACK_WIN: {
        presentationHints.push({ kind: 'rack-win', winner: o.winner, reason: o.reason });
        next.pendingDecision = null;
        break;
      }
      case OUTCOME_TYPES.SPOT_BALLS: {
        presentationHints.push({
          kind: o.type,
          ids: o.ids ? [...o.ids] : undefined,
          reason: o.reason
        });
        tableHints.push({
          kind: 'spot-balls',
          ids: o.ids ? [...o.ids] : [],
          reason: o.reason
        });
        break;
      }
      case OUTCOME_TYPES.RERACK: {
        presentationHints.push({ kind: o.type, reason: o.reason });
        tableHints.push({ kind: 'rerack', reason: o.reason || '' });
        break;
      }
      case OUTCOME_TYPES.EVENT: {
        presentationHints.push({ kind: 'event', event: o.event });
        break;
      }
      default:
        notes.push(`unknown-outcome:${o?.type}`);
    }
  }

  next.stateVersion = (next.stateVersion || 0) + 1;
  const inv = checkRulesStateInvariants(next);
  if (inv.length) {
    throw new OutcomeBatchError(inv, notes);
  }

  return {
    ok: true,
    state: next,
    applied: ordered,
    notes,
    awaitingDecision: Boolean(next.pendingDecision) || batchRequiresDecision(ordered),
    presentationHints,
    tableHints
  };
}

/**
 * Safe apply that returns `{ ok:false }` instead of throwing.
 * @param {import('./contracts.js').RulesState} state
 * @param {object[]} outcomes
 */
export function tryApplyOutcomes(state, outcomes) {
  try {
    return applyOutcomes(state, outcomes);
  } catch (err) {
    if (err instanceof OutcomeBatchError) {
      return { ok: false, errors: err.errors, notes: err.notes || [] };
    }
    throw err;
  }
}

/**
 * @param {import('./contracts.js').RulesState} state
 */
export function clearPendingDecision(state) {
  const next = structuredCloneSafe(state);
  next.pendingDecision = null;
  next.stateVersion = (next.stateVersion || 0) + 1;
  return next;
}
