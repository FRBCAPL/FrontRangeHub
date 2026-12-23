/**
 * Phase 4F.2 — lightweight Canvas render projection (high-frequency).
 * Does not deep-clone full session authority. Returned objects are frozen.
 */
export const RENDER_PROJECTION_VERSION = '4f.2';

/**
 * @param {object} session  createGameSession instance with getRenderTable()
 * @returns {object|null}
 */
export function createRenderProjection(session) {
  if (!session || typeof session.getRenderTable !== 'function') {
    return null;
  }
  const table = session.getRenderTable();
  return Object.freeze({
    version: RENDER_PROJECTION_VERSION,
    source: table.source,
    shotId: table.shotId,
    frameIndex: table.frameIndex,
    cueBall: table.cueBall,
    balls: table.balls
  });
}
