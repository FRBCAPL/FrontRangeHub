/**
 * Pure atomic applicator: RulesState + RulesOutcome[] → next RulesState.
 * Does not mutate inputs. Does not run UI / audio / coaching.
 */
import { OUTCOME_TYPES, structuredCloneSafe } from './contracts.js';
import { resolveOutcomeConflicts, batchRequiresDecision } from './ordering.js';

/**
 * @typedef {object} ApplyResult
 * @property {import('./contracts.js').RulesState} state
 * @property {object[]} applied
 * @property {string[]} notes
 * @property {boolean} awaitingDecision
 * @property {object[]} presentationHints  // non-authoritative; host maps to tips/splash/audio
 */

/**
 * Apply a batch of outcomes atomically to rules state.
 * @param {import('./contracts.js').RulesState} state
 * @param {object[]} outcomes
 * @returns {ApplyResult}
 */
export function applyOutcomes(state, outcomes) {
  const { ordered, notes } = resolveOutcomeConflicts(outcomes || []);
  const next = structuredCloneSafe(state);
  const presentationHints = [];

  for (const o of ordered) {
    switch (o.type) {
      case OUTCOME_TYPES.PATCH_STATE: {
        Object.assign(next, o.patch || {});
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
        // Consecutive-foul counters are patched explicitly by discipline/common
        // primitives (three-foul enabled only). FOUL itself is interpretive + hint.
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
        presentationHints.push({ kind: 'warning', code: o.code, player: o.player, detail: o.detail });
        break;
      }
      case OUTCOME_TYPES.SWITCH_SHOOTER: {
        next.shooter = o.player;
        break;
      }
      case OUTCOME_TYPES.CONTINUE_SHOOTER: {
        // no shooter change
        break;
      }
      case OUTCOME_TYPES.BALL_IN_HAND: {
        next.pushOut = { ...(next.pushOut || {}), available: next.pushOut?.available ?? false };
        presentationHints.push({
          kind: 'ball-in-hand',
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
      case OUTCOME_TYPES.SPOT_BALLS:
      case OUTCOME_TYPES.RERACK: {
        presentationHints.push({
          kind: o.type,
          ids: o.ids ? [...o.ids] : undefined,
          reason: o.reason
        });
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

  return {
    state: next,
    applied: ordered,
    notes,
    awaitingDecision: Boolean(next.pendingDecision) || batchRequiresDecision(ordered),
    presentationHints
  };
}

/**
 * Clear pending decision after an authorized PlayerDecision is accepted by rules.
 * (Full applyDecision lives in discipline modules in 3B+; this is the state hook.)
 * @param {import('./contracts.js').RulesState} state
 */
export function clearPendingDecision(state) {
  const next = structuredCloneSafe(state);
  next.pendingDecision = null;
  return next;
}
