/**
 * Builders for RulesOutcome objects. Pure factories — no side effects.
 */
import { OUTCOME_TYPES, DECISION_KINDS } from './contracts.js';
import { createDecisionId } from './decisions.js';

/** @typedef {import('./contracts.js').PlayerId} PlayerId */

export function patchState(patch) {
  return { type: OUTCOME_TYPES.PATCH_STATE, patch: { ...patch } };
}

export function spotBalls(ids, reason = '') {
  return { type: OUTCOME_TYPES.SPOT_BALLS, ids: [...ids], reason };
}

export function ballInHand(player, region = 'anywhere') {
  return { type: OUTCOME_TYPES.BALL_IN_HAND, player, region };
}

export function switchShooter(player) {
  return { type: OUTCOME_TYPES.SWITCH_SHOOTER, player };
}

export function continueShooter() {
  return { type: OUTCOME_TYPES.CONTINUE_SHOOTER };
}

export function pushOutOffer(player) {
  return { type: OUTCOME_TYPES.PUSH_OUT_OFFER, player };
}

/** End the post-break push-out window (first play stroke consumed it). */
export function clearPushOutOffer() {
  return patchState({ pushOut: { available: false, pending: false } });
}

/**
 * @param {object} decision
 * @param {string} decision.kind
 * @param {PlayerId} decision.toPlayer
 * @param {string[]} decision.options
 * @param {object} [decision.payload]
 * @param {string} [decision.id] required for production; auto-filled if state passed
 * @param {import('./contracts.js').RulesState} [decision.state] used to mint id when missing
 */
export function requestDecision(decision) {
  const id = decision.id || (decision.state ? createDecisionId(decision.state) : null);
  if (!id) {
    throw new Error('requestDecision requires decision.id or decision.state for id minting');
  }
  return {
    type: OUTCOME_TYPES.REQUEST_DECISION,
    decision: {
      kind: decision.kind,
      toPlayer: decision.toPlayer,
      options: [...decision.options],
      payload: decision.payload ? { ...decision.payload } : undefined,
      id
    }
  };
}

export function warning(code, player, detail) {
  return { type: OUTCOME_TYPES.WARNING, code, player, detail };
}

export function foul(code, player, detail) {
  return { type: OUTCOME_TYPES.FOUL, code, player, detail };
}

export function scoreDelta(player, delta, reason = '') {
  return { type: OUTCOME_TYPES.SCORE_DELTA, player, delta, reason };
}

export function oweDelta(player, delta, reason = '') {
  return { type: OUTCOME_TYPES.OWE_DELTA, player, delta, reason };
}

export function rackWin(winner, reason = '') {
  return { type: OUTCOME_TYPES.RACK_WIN, winner, reason };
}

export function gameLoss(loser, reason = '') {
  return { type: OUTCOME_TYPES.GAME_LOSS, loser, reason };
}

export function rerack(reason = '') {
  return { type: OUTCOME_TYPES.RERACK, reason };
}

export function rulesEvent(event) {
  return { type: OUTCOME_TYPES.EVENT, event: { ...event } };
}

/** Convenience: push-out accept/return card for incoming player. */
export function requestPushOutDecision(toPlayer, state) {
  return requestDecision({
    kind: DECISION_KINDS.PUSH_OUT_ACCEPT_RETURN,
    toPlayer,
    options: ['accept-table', 'return-shot'],
    state
  });
}

/** Convenience: illegal call-shot accept / shooter-again. */
export function requestIllegalPocketDecision(toPlayer, balls = [], state) {
  return requestDecision({
    kind: DECISION_KINDS.ILLEGAL_POCKET_ACCEPT,
    toPlayer,
    options: ['accept-table', 'shooter-again'],
    payload: { balls: [...balls] },
    state
  });
}

/** CSI 8-Ball 2-3-3: incoming player chooses who breaks the re-rack. */
export function requestIllegalBreakRerackDecision(toPlayer, state, payload = {}) {
  return requestDecision({
    kind: DECISION_KINDS.ILLEGAL_BREAK_RERACK,
    toPlayer,
    options: ['incoming-breaks', 'original-breaks'],
    payload: { ...payload },
    state
  });
}

/** Dedicated foul-count helpers (prefer over open-ended patch for counters). */
export function setConsecutiveFouls(consecutiveFouls) {
  return patchState({ consecutiveFouls: { ...consecutiveFouls } });
}

export function setThreeFoulWarned(threeFoulWarned) {
  return patchState({ threeFoulWarned: { ...threeFoulWarned } });
}
