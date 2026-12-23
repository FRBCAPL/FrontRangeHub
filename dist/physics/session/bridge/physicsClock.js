/**
 * Wall-clock gate for live ball physics.
 * The simulation itself is still "one frame" of motion; this decides how many
 * of those frames belong to each screen refresh so 60 Hz and 144 Hz match.
 */

export const PHYSICS_HZ = 60;
export const PHYSICS_STEP_MS = 1000 / PHYSICS_HZ;
/** A long hitch may catch up this many steps, then drops the rest. */
export const MAX_PHYSICS_STEPS_PER_TICK = 3;

/**
 * @param {{ lastTimestamp: number|null, pendingMs: number }} clock
 * @param {number} timestamp requestAnimationFrame time
 * @param {number} [rate] 1 = realtime. Higher runs faster (spectator catch-up).
 * @returns {{ steps: number }}
 */
export function takePhysicsSteps(clock, timestamp, rate = 1) {
  const speed = Math.max(1, Number(rate) || 1);
  const stepMs = PHYSICS_STEP_MS / speed;
  const maxSteps = Math.max(1, Math.round(MAX_PHYSICS_STEPS_PER_TICK * speed));

  if (!clock || !Number.isFinite(timestamp)) {
    return { steps: 1 };
  }

  if (clock.lastTimestamp == null) {
    clock.lastTimestamp = timestamp;
    clock.pendingMs = 0;
    return { steps: 1 };
  }

  let elapsed = timestamp - clock.lastTimestamp;
  clock.lastTimestamp = timestamp;
  if (!(elapsed > 0)) elapsed = 0;
  const cap = stepMs * maxSteps;
  if (elapsed > cap) elapsed = cap;

  let pending = (Number(clock.pendingMs) || 0) + elapsed;
  let steps = 0;
  while (pending >= stepMs && steps < maxSteps) {
    pending -= stepMs;
    steps += 1;
  }
  if (steps >= maxSteps) pending = 0;
  clock.pendingMs = pending;
  return { steps };
}
