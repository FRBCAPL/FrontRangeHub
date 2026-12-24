/**
 * Ghost / first-contact marker from the existing aim trajectory prediction.
 * The cue collision point is the cue-ball center at first object contact,
 * including supported cushion-first shots. If prediction has no contact,
 * no marker is invented.
 */
export function predictedContactFromTrajectories(trajectories) {
  if (!trajectories) return null;
  const cue = trajectories.cue || trajectories['cue'];
  const points = cue?.points;
  if (!Array.isArray(points) || points.length < 2) return null;
  const hit = points.find((point) => point && point.collision);
  if (!hit || !Number.isFinite(hit.x) || !Number.isFinite(hit.y)) return null;
  return {
    x: hit.x,
    y: hit.y,
    objectId: trajectories.firstObjectId ?? null,
    railsBefore: Number(trajectories.cueRailsBeforeObject) || 0
  };
}
