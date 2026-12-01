/**
 * Phase 4F.4 — session-engine Phase A scenario runner (benchmark harness).
 * Isolated from production SimplePoolGame.
 */
import { createLocalPlaySession, createHumanLocalAdapter } from '../adapters/index.js';
import { createPresentationBridge } from '../bridge/index.js';
import { createCommandEnvelope, COMMAND_TYPES, SESSION_LIFECYCLE } from '../contracts.js';
import { sampleIdle, sampleUntil, summarizeFrames, aggregateRuns } from './measureFrames.js';

export const SESSION_SCENARIO_RUNNER_VERSION = '4f.4';

const STRIKES = Object.freeze({
  fullBreak: Object.freeze({ angle: 0, power: 0.92, timingOffset: 0, english: 0, englishDirection: 90 }),
  softCut: Object.freeze({ angle: 0.18, power: 0.42, timingOffset: 0, english: 0, englishDirection: 90 }),
  midRack: Object.freeze({ angle: -0.12, power: 0.55, timingOffset: 0, english: 0, englishDirection: 90 }),
  spinShot: Object.freeze({ angle: 0.08, power: 0.6, timingOffset: 0, english: 0.55, englishDirection: 0 })
});

function hostStart(session) {
  const snap = session.getSnapshot();
  return session.dispatch(
    createCommandEnvelope({
      commandId: `bench_start_${Date.now()}`,
      type: COMMAND_TYPES.START_MATCH,
      expectedStateVersion: snap.stateVersion,
      payload: { breakerSeat: 1 }
    }),
    { actorId: 'host', allowSystem: true }
  );
}

function makeSession() {
  return createLocalPlaySession({
    discipline: 'nineball',
    players: [
      { id: 'p1', seat: 1, controller: 'human' },
      { id: 'p2', seat: 2, controller: 'computer' }
    ],
    policyProfile: 'local-deterministic'
  });
}

/**
 * Fire a controlled strike and measure Phase A (strike → leave shot_in_flight).
 */
export async function runPhaseAShot(strike, { label = 'shot' } = {}) {
  const session = makeSession();
  const human = createHumanLocalAdapter({ session, playerId: 'p1', seat: 1 });
  const bridge = createPresentationBridge({
    session,
    onRender: () => {},
    onGameplay: () => {},
    rafOpts: {
      raf: (fn) => requestAnimationFrame(fn),
      caf: (id) => cancelAnimationFrame(id)
    }
  });
  hostStart(session);
  const began = human.commitAndBeginShot({ ...strike });
  if (!began.ok) {
    bridge.dispose();
    human.dispose();
    return { ok: false, label, reason: began.reason || 'begin-failed', errors: began.errors };
  }
  // Bridge starts on SHOT_BEGAN; ensure owner claimed
  if (!session.getAnimationOwnerId()) {
    bridge.startAnimation?.();
  }

  // Ensure scheduler owns animation before sampling (bridge may race SHOT_BEGAN).
  bridge.startAnimation?.();

  const phaseA = await sampleUntil({
    shouldStop: () => {
      const life = session.getLifecycle?.() || session.getSnapshot().lifecycle;
      return life !== SESSION_LIFECYCLE.SHOT_IN_FLIGHT;
    },
    maxMs: 14000
  });

  // Settlement timing (Phase B) — wall clock from leave-flight until not awaiting_settlement
  const tB0 = performance.now();
  let settleMs = 0;
  for (let i = 0; i < 120; i += 1) {
    const life = session.getLifecycle?.() || session.getSnapshot().lifecycle;
    if (life !== SESSION_LIFECYCLE.AWAITING_SETTLEMENT) {
      settleMs = Math.round(performance.now() - tB0);
      break;
    }
    await new Promise((r) => setTimeout(r, 16));
  }

  const life = session.getLifecycle?.() || session.getSnapshot().lifecycle;
  bridge.dispose();
  human.dispose();
  return {
    ok: !phaseA.timedOut,
    label,
    strike: { ...strike },
    phase: 'A_strike_to_physical_rest',
    engineMode: 'session',
    ...phaseA,
    settlementDurationMs: settleMs,
    lifecycleAfter: life,
    reason: phaseA.timedOut ? 'phase-a-timeout' : null
  };
}

export async function runIdleSample(durationMs = 5000) {
  // Idle uses a live session mount so the same page/engine is present (no physics).
  const session = makeSession();
  hostStart(session);
  const idle = await sampleIdle(durationMs);
  return {
    ok: true,
    label: 'idleAiming',
    engineMode: 'session',
    phase: 'idle',
    ...idle
  };
}

/**
 * Run N repeats of named scenarios. Soft-cut / mid / spin reuse matched strikes.
 */
export async function runSessionBenchmarkSuite({
  repeats = 5,
  includeIdle = true,
  onProgress = null
} = {}) {
  const results = {
    version: SESSION_SCENARIO_RUNNER_VERSION,
    engineMode: 'session',
    scenarios: {}
  };

  const runNamed = async (name, strike) => {
    const runs = [];
    for (let i = 0; i < repeats; i += 1) {
      onProgress?.({ scenario: name, run: i + 1, repeats });
      const r = await runPhaseAShot(strike, { label: `${name}#${i + 1}` });
      runs.push(r);
    }
    results.scenarios[name] = {
      strike: { ...strike },
      runs,
      aggregate: aggregateRuns(runs.filter((r) => r.ok))
    };
  };

  if (includeIdle) {
    const idleRuns = [];
    for (let i = 0; i < Math.min(repeats, 5); i += 1) {
      onProgress?.({ scenario: 'idleAiming', run: i + 1, repeats });
      idleRuns.push(await runIdleSample(4000));
    }
    results.scenarios.idleAiming = {
      runs: idleRuns,
      aggregate: aggregateRuns(idleRuns)
    };
  }

  await runNamed('fullRackBreak', STRIKES.fullBreak);
  await runNamed('softCut', STRIKES.softCut);
  await runNamed('ordinaryMidRack', STRIKES.midRack);
  await runNamed('spinShot', STRIKES.spinShot);

  return results;
}

export { STRIKES, summarizeFrames, aggregateRuns };
