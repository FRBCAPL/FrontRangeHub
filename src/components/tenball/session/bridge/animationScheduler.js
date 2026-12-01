/**
 * Phase 4F.2 — single-owner animation scheduler for session.stepPhysicsFrame.
 * Prevents duplicate rAF loops on the same session. Presentation-only timing.
 */
export const ANIMATION_SCHEDULER_VERSION = '4f.2';

/**
 * @param {object} args
 * @param {object} args.session
 * @param {(proj: object|null) => void} [args.onFrame]
 * @param {() => object|null} [args.getRenderProjection]
 * @param {typeof requestAnimationFrame} [args.raf]
 * @param {typeof cancelAnimationFrame} [args.caf]
 */
export function createAnimationScheduler({
  session,
  ownerId = null,
  onFrame = null,
  getRenderProjection = null,
  raf = globalThis.requestAnimationFrame?.bind(globalThis),
  caf = globalThis.cancelAnimationFrame?.bind(globalThis)
} = {}) {
  if (!session || typeof session.stepPhysicsFrame !== 'function') {
    throw new Error('createAnimationScheduler requires session.stepPhysicsFrame');
  }

  let disposed = false;
  let running = false;
  let handle = null;
  let frames = 0;
  const stepOwnerId = ownerId || `anim_${Math.random().toString(36).slice(2, 10)}`;

  function readLifecycle() {
    if (typeof session.getLifecycle === 'function') {
      return session.getLifecycle();
    }
    // Fallback for older session shapes — avoid on the hot path when getLifecycle exists.
    return session.getSnapshot?.()?.lifecycle;
  }

  function tick() {
    handle = null;
    if (disposed || !running) return;
    const result = session.stepPhysicsFrame({ ownerId: stepOwnerId });
    frames += 1;
    if (typeof onFrame === 'function') {
      try {
        onFrame(typeof getRenderProjection === 'function' ? getRenderProjection() : null, result);
      } catch {
        /* presentation isolation */
      }
    }
    if (disposed || !running) return;
    const life = result?.lifecycle || readLifecycle();
    if (result?.allStopped || result?.ok === false || life !== 'shot_in_flight') {
      running = false;
      return;
    }
    if (typeof raf === 'function') {
      handle = raf(tick);
    } else {
      // Node / headless: cooperative single-step chain without browser rAF
      handle = setTimeout(tick, 0);
    }
  }

  function start() {
    if (disposed) return { ok: false, reason: 'disposed' };
    if (running) return { ok: false, reason: 'already-running' };
    if (readLifecycle() !== 'shot_in_flight') {
      return { ok: false, reason: 'not-in-flight' };
    }
    if (typeof session.claimAnimationOwner === 'function') {
      const claimed = session.claimAnimationOwner(stepOwnerId);
      if (!claimed.ok) {
        return { ok: false, reason: claimed.reason || 'claim-failed', errors: claimed.errors };
      }
    }
    running = true;
    if (typeof raf === 'function') {
      handle = raf(tick);
    } else {
      handle = setTimeout(tick, 0);
    }
    return { ok: true, ownerId: stepOwnerId };
  }

  function stop() {
    running = false;
    if (handle != null) {
      if (typeof caf === 'function' && typeof raf === 'function') {
        caf(handle);
      } else {
        clearTimeout(handle);
      }
      handle = null;
    }
    if (typeof session.releaseAnimationOwner === 'function') {
      session.releaseAnimationOwner(stepOwnerId);
    }
  }

  function dispose() {
    disposed = true;
    stop();
  }

  return {
    version: ANIMATION_SCHEDULER_VERSION,
    ownerId: stepOwnerId,
    start,
    stop,
    dispose,
    isRunning: () => running && !disposed,
    isDisposed: () => disposed,
    frameCount: () => frames
  };
}
