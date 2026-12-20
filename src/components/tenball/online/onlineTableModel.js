/**
 * Helpers to hydrate lean MP table/strike into shapes the physics repro path accepts.
 */
import { clonePhysicalTable } from '../session/physicalTable.js';
import { createInFlightShot, stepFlightFrame } from '../session/shotExecution.js';
import { takePhysicsSteps } from '../session/bridge/physicsClock.js';

export function hydrateLeanTable(lean) {
  if (!lean?.cueBall) return null;
  return clonePhysicalTable({
    cueBall: lean.cueBall,
    balls: Array.isArray(lean.balls) ? lean.balls : [],
    completeBallList: true
  });
}

export function hydrateLeanStrike(strike) {
  if (!strike) return null;
  return {
    vx: Number(strike.vx) || 0,
    vy: Number(strike.vy) || 0,
    spinX: Number(strike.spinX) || 0,
    spinY: Number(strike.spinY) || 0,
    spinFollow: Number(strike.spinFollow) || 0,
    spinSide: Number(strike.spinSide) || 0
  };
}

/**
 * Animate a flight with requestAnimationFrame; returns a cancel function.
 * Steps on the same 60 Hz clock as offline createAnimationScheduler.
 * framesPerTick above 1 is a wall-clock catch-up rate for a late spectator.
 */
export function playOnlineFlight({
  tableBefore,
  strike,
  onFrame,
  onDone,
  framesPerTick = 1
}) {
  const table = hydrateLeanTable(tableBefore);
  const resolved = hydrateLeanStrike(strike);
  if (!table || !resolved) {
    onDone?.({ ok: false, reason: 'missing-table-or-strike' });
    return () => {};
  }
  const started = createInFlightShot({
    table,
    strike: resolved,
    preShotContext: {},
    shotId: strike.shotId || 'online-repro'
  });
  if (!started.ok) {
    onDone?.({ ok: false, reason: 'flight-start-failed', errors: started.errors });
    return () => {};
  }

  let cancelled = false;
  let raf = 0;
  const stepsPerPaint = Math.max(1, Math.floor(Number(framesPerTick) || 1));
  const clock = { lastTimestamp: null, pendingMs: 0 };

  const tick = (timestamp) => {
    if (cancelled) return;
    const { steps } = takePhysicsSteps(clock, timestamp, stepsPerPaint);
    for (let i = 0; i < steps; i += 1) {
      const stepped = stepFlightFrame(started.flight);
      if (!stepped.ok || started.flight.completed) {
        onFrame?.(started.flight);
        const failed = !stepped.ok && stepped.reason !== 'already-completed';
        const timedOut = Boolean(started.flight.timedOut);
        onDone?.({
          ok: !failed && !timedOut,
          reason: failed ? (stepped.reason || 'flight-step-failed') : (timedOut ? 'step-limit' : null),
          cueBall: started.flight.cueBall,
          balls: started.flight.balls
        });
        return;
      }
    }
    if (steps > 0) onFrame?.(started.flight);
    raf = requestAnimationFrame(tick);
  };

  raf = requestAnimationFrame(tick);
  return () => {
    cancelled = true;
    if (raf) cancelAnimationFrame(raf);
  };
}

export function flightToLeanTable(flight) {
  if (!flight) return null;
  return {
    cueBall: flight.cueBall
      ? {
        x: flight.cueBall.x,
        y: flight.cueBall.y,
        visible: flight.cueBall.visible !== false,
        pocketed: Boolean(flight.cueBall.pocketed)
      }
      : null,
    balls: (flight.balls || []).map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      pocketed: Boolean(b.pocketed),
      visible: b.visible !== false && !b.pocketed
    }))
  };
}
