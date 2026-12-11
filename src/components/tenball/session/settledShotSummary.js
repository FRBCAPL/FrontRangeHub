/**
 * Compact, read-only facts about one settled shot (shooter, break, balls dropped).
 * Attached to `settlement-committed` for stats; rules never read it.
 */

function liveObjectBallCount(balls) {
  return (balls || []).filter((b) => typeof b?.id === 'number' && !b.pocketed && b.visible !== false).length;
}

/**
 * @param {object} proposal  committed settlement proposal (has evalCtx)
 * @param {object|null} lastPhysical  auth.lastPhysicalResult for the same shot
 * @returns {object|null}
 */
export function summarizeSettledShot(proposal, lastPhysical) {
  try {
    if (!lastPhysical || lastPhysical.shotId !== proposal?.shotId) return null;
    const pre = lastPhysical.preShotContext || {};
    const physical = lastPhysical.physical || {};
    const ctx = proposal.evalCtx || {};
    const shooter = Number(pre.shooter);
    return {
      shooter: shooter === 1 || shooter === 2 ? shooter : null,
      isBreakShot: Boolean(ctx.isBreakShot ?? pre.rulesPhase === 'break'),
      isPushOut: Boolean(ctx.isPushOutStroke),
      pocketed: (physical.pocketed || [])
        .map((p) => p?.id)
        .filter((id) => typeof id === 'number'),
      cueScratched: Boolean(physical.cueScratched),
      objectBallsBefore: liveObjectBallCount(pre.table?.balls)
    };
  } catch {
    return null;
  }
}
