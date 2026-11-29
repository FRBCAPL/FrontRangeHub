/**
 * Pure push-out eligibility helpers (9/10-Ball).
 * Does not present UI; host/session owns dialogs.
 */

/**
 * After a legal break comes to rest, enable push-out for the incoming first shot.
 * Mirrors turnStateMachine.shouldEnablePushOut + allowPushOut config.
 * @param {{ allowPushOut: boolean, previousPhase: string, allStopped: boolean }} args
 */
export function isPushOutAvailableAfterBreak({ allowPushOut, previousPhase, allStopped }) {
  return Boolean(allowPushOut) && previousPhase === 'break' && Boolean(allStopped);
}

/**
 * Shipping behavior: after a break foul, incoming player may still push out (with BIH).
 * @param {{ allowPushOut: boolean, wasBreakRelated: boolean }} args
 */
export function isPushOutAvailableAfterBreakFoul({ allowPushOut, wasBreakRelated }) {
  return Boolean(allowPushOut) && Boolean(wasBreakRelated);
}

/**
 * Whether a foul type / phase context counts as break-related for push-out.
 * @param {string|null} foulCode
 * @param {{ phase?: string, isBreakShot?: boolean }} ctx
 */
export function isBreakRelatedFoul(foulCode, ctx = {}) {
  if (ctx.isBreakShot || ctx.phase === 'break') return true;
  return String(foulCode || '').startsWith('break_');
}
