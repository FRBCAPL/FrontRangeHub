/**
 * Pure push-out eligibility helpers (9/10-Ball).
 * Does not present UI; host/session owns dialogs.
 *
 * CSI §3-4 (9-Ball) / matching 10-Ball: push-out is only for the first shot
 * after a break with no foul. A break foul gives ball in hand — not push-out.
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
 * CSI: never offer push-out after a break foul (incoming player has BIH only).
 * Kept as a named helper so call sites stay explicit.
 * @param {{ allowPushOut?: boolean, wasBreakRelated?: boolean }} [_args]
 */
export function isPushOutAvailableAfterBreakFoul(_args = {}) {
  return false;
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
