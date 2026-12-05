/**
 * Classify the lined-up aim from predicted trajectories:
 * direct | bank | kick | combo.
 */

const clampInt = (value, min, max) => Math.max(min, Math.min(max, Math.floor(Number(value) || 0)));

/**
 * @param {object} opts
 * @param {object} [opts.trajectories] predictAllBallTrajectories result
 * @param {number|null} [opts.ballId] called / aimed object ball
 * @param {number} [opts.cueRailsBeforeObject] cue cushions before first object hit
 * @returns {{
 *   kind: 'direct'|'bank'|'kick'|'combo',
 *   kickRails: number,
 *   objectRails: number,
 *   isCombo: boolean,
 *   firstObjectId: number|null,
 *   targetId: number|null
 * }}
 */
export function classifyAimShot({
  trajectories = null,
  ballId = null,
  cueRailsBeforeObject = 0
} = {}) {
  const firstObjectId = trajectories?.firstObjectId != null
    ? Number(trajectories.firstObjectId)
    : null;
  const targetId = ballId != null
    ? Number(ballId)
    : firstObjectId;

  const kickRails = clampInt(
    cueRailsBeforeObject || trajectories?.cueRailsBeforeObject || 0,
    0,
    4
  );

  const path = targetId != null && trajectories
    ? trajectories[targetId] || trajectories[String(targetId)]
    : null;
  const points = path?.points || [];

  let objectRails = 0;
  let collisions = 0;
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    if (p?.pocketed) break;
    if (p?.bounced) objectRails += 1;
    if (p?.collision) collisions += 1;
  }
  objectRails = clampInt(objectRails, 0, 4);

  // Cue hits A, call is B → combo. Extra collisions on the target path also smell like a combo.
  const isCombo = (
    firstObjectId != null
    && targetId != null
    && firstObjectId !== targetId
  ) || collisions >= 2;

  let kind = 'direct';
  if (kickRails > 0) kind = 'kick';
  else if (isCombo) kind = 'combo';
  else if (objectRails > 0) kind = 'bank';

  return {
    kind,
    kickRails,
    objectRails,
    isCombo,
    firstObjectId: Number.isFinite(firstObjectId) ? firstObjectId : null,
    targetId: Number.isFinite(targetId) ? targetId : null
  };
}
