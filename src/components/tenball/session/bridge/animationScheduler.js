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

  function tick() {
    handle = null;
    if (disposed || !running) return;
    const result = session.stepPhysicsFrame();
    frames += 1;
    if (typeof onFrame === 'function') {
      try {
        onFrame(typeof getRenderProjection === 'function' ? getRenderProjection() : null, result);
      } catch {
        /* presentation isolation */
      }
    }
    if (disposed || !running) return;
    if (result?.allStopped || result?.ok === false
      || session.getSnapshot()?.lifecycle !== 'shot_in_flight') {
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
    const snap = session.getSnapshot();
    if (snap.lifecycle !== 'shot_in_flight') {
      return { ok: false, reason: 'not-in-flight' };
    }
    running = true;
    if (typeof raf === 'function') {
      handle = raf(tick);
    } else {
      handle = setTimeout(tick, 0);
    }
    return { ok: true };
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
  }

  function dispose() {
    disposed = true;
    stop();
  }

  return {
    version: ANIMATION_SCHEDULER_VERSION,
    start,
    stop,
    dispose,
    isRunning: () => running && !disposed,
    isDisposed: () => disposed,
    frameCount: () => frames
  };
}
