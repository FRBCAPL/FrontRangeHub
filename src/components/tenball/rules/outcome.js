/**
 * Builders for RulesOutcome objects. Pure factories — no side effects.
 */
import { OUTCOME_TYPES, DECISION_KINDS } from './contracts.js';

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

/**
 * @param {object} decision
 * @param {string} decision.kind
 * @param {PlayerId} decision.toPlayer
 * @param {string[]} decision.options
 * @param {object} [decision.payload]
 * @param {string} [decision.id]
 */
export function requestDecision(decision) {
  return {
    type: OUTCOME_TYPES.REQUEST_DECISION,
    decision: {
      kind: decision.kind,
      toPlayer: decision.toPlayer,
      options: [...decision.options],
      payload: decision.payload ? { ...decision.payload } : undefined,
      id: decision.id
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
export function requestPushOutDecision(toPlayer) {
  return requestDecision({
    kind: DECISION_KINDS.PUSH_OUT_ACCEPT_RETURN,
    toPlayer,
    options: ['accept-table', 'return-shot']
  });
}

/** Convenience: illegal call-shot accept / shooter-again. */
export function requestIllegalPocketDecision(toPlayer, balls = []) {
  return requestDecision({
    kind: DECISION_KINDS.ILLEGAL_POCKET_ACCEPT,
    toPlayer,
    options: ['accept-table', 'shooter-again'],
    payload: { balls: [...balls] }
  });
}
