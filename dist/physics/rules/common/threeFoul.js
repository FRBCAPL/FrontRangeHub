/**
 * Pure three-foul progress — mirrors SimplePoolGame.handleFoul shipping policy.
 *
 * CSI/shipping: loss on three successive fouls only after a two-foul warning.
 * If count reaches 3 without a prior warning, warn now (do not lose yet).
 */

/**
 * @param {object} args
 * @param {boolean} args.enabled
 * @param {number} args.consecutiveBefore  fouls before this one
 * @param {boolean} args.warnedBefore
 * @returns {{
 *   consecutive: number,
 *   loss: boolean,
 *   warnNow: boolean,
 *   warnedAfter: boolean
 * }}
 */
export function evaluateThreeFoulProgress({
  enabled,
  consecutiveBefore = 0,
  warnedBefore = false
}) {
  if (!enabled) {
    return {
      consecutive: 0,
      loss: false,
      warnNow: false,
      warnedAfter: Boolean(warnedBefore)
    };
  }

  const consecutive = (Number(consecutiveBefore) || 0) + 1;
  const loss = consecutive >= 3 && Boolean(warnedBefore);
  const warnNow = !loss && (consecutive === 2 || (consecutive >= 3 && !warnedBefore));
  return {
    consecutive,
    loss,
    warnNow,
    warnedAfter: Boolean(warnedBefore) || warnNow
  };
}

/**
 * Reset counters after a legal (non-foul) shot by the shooter.
 * @param {{1:number,2:number}} consecutiveFouls
 * @param {1|2} shooter
 */
export function clearConsecutiveFoulsForPlayer(consecutiveFouls, shooter) {
  return {
    1: consecutiveFouls?.[1] || 0,
    2: consecutiveFouls?.[2] || 0,
    [shooter]: 0
  };
}
