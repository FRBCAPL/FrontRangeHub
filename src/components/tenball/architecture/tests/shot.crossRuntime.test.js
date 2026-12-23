/**
 * The same starting table and recorded strike must finish the same way
 * in Node, Edge, Firefox and WebKit.
 * Collision order and pocketed balls stay exact.
 * Positions may differ by at most POSITION_TOLERANCE.
 * Exact matching was attempted first. Remaining last-bit drift comes from
 * Math.pow in the settle-speed blend, which is still speed-dependent.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSessionMatchRuntime } from '../../session/host/createSessionMatchRuntime.js';
import { COMMAND_TYPES, createCommandEnvelope } from '../../session/contracts.js';
import {
  createInFlightShot,
  runFlightUntilRest,
  stepFlightFrame
} from '../../session/shotExecution.js';
import { clonePhysicalTable } from '../../session/physicalTable.js';
import { takePhysicsSteps } from '../../session/bridge/physicsClock.js';

const store = new Map();
if (typeof globalThis.localStorage === 'undefined') {
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key)
  };
}
if (typeof globalThis.window === 'undefined') globalThis.window = globalThis;
if (typeof globalThis.CustomEvent === 'undefined') {
  globalThis.CustomEvent = class {
    constructor(type, init) {
      this.type = type;
      Object.assign(this, init);
    }
  };
}

const here = dirname(fileURLToPath(import.meta.url));
const BROWSERS = ['edge', 'firefox', 'webkit'];
const RATES = [30, 60, 144];
const GAMES = ['eightball', 'nineball', 'tenball', 'onepocket', 'straightpool'];
const SEEDS = ['play-pool-3d-eightball', 'rack-seed-a', 'rack-seed-b', '42'];
const POSITION_TOLERANCE = 1e-9;

const SHOT_VARIANTS = [
  { power: 1, angle: 0, english: 0, englishDirection: 90 },
  { power: 0.92, angle: 0.02, english: 0, englishDirection: 90 },
  { power: 0.86, angle: -0.035, english: 0.25, englishDirection: 0 },
  { power: 0.7, angle: 0.05, english: 0.4, englishDirection: 180 },
  { power: 0.55, angle: -0.06, english: 0.3, englishDirection: 270 }
];

function buildShots() {
  const shots = [];
  for (const game of GAMES) {
    for (const seed of SEEDS) {
      for (const variant of SHOT_VARIANTS) {
        shots.push({
          name: `${game} ${seed} p${variant.power} a${variant.angle} e${variant.english}`,
          game,
          seed,
          ...variant
        });
      }
    }
  }
  return shots;
}

function recordShot(shot) {
  const runtime = createSessionMatchRuntime({
    discipline: shot.game,
    vsComputer: false,
    breakerSeat: 1,
    matchSeed: shot.seed,
    enableAutosave: false
  });
  if (shot.game === 'onepocket') {
    const snap = runtime.session.getSnapshot();
    const decision = snap.pendingDecision || snap.rules?.pendingDecision;
    const resolved = runtime.session.dispatch(
      createCommandEnvelope({
        commandId: `parity_pocket_${shot.seed}`,
        type: COMMAND_TYPES.RESOLVE_DECISION,
        expectedStateVersion: snap.stateVersion,
        actorId: 'p1',
        payload: { decisionId: decision.id, option: 'top-right' }
      }),
      { actorId: 'p1', adapter: 'local' }
    );
    if (!resolved.ok) {
      runtime.dispose();
      throw new Error(`${shot.name} pocket choice failed: ${resolved.reason || 'unknown'}`);
    }
  }
  const begun = runtime.human.commitAndBeginShot({
    angle: shot.angle,
    power: shot.power,
    english: shot.english,
    englishDirection: shot.englishDirection,
    timingOffset: 0,
    powerOffset: 0
  });
  if (!begun.ok) {
    runtime.dispose();
    throw new Error(`${shot.name} was rejected: ${begun.reason || 'unknown'}`);
  }
  const recorded = runtime.session.getLastResolvedStrike();
  runtime.dispose();
  return {
    name: shot.name,
    game: shot.game,
    power: shot.power,
    table: recorded.tableBefore,
    strike: recorded.strike
  };
}

function summarize(flight) {
  return {
    frames: flight.frameIndex,
    pocketed: [...flight.pocketedThisShot],
    cueVisible: flight.cueBall.visible !== false,
    collisions: flight.events
      .filter((e) => e.type === 'collision' || e.type === 'first-contact')
      .map((e) => (e.type === 'first-contact' ? ['first', e.ballId] : [e.a, e.b])),
    cue: { x: flight.cueBall.x, y: flight.cueBall.y, visible: flight.cueBall.visible !== false },
    balls: flight.balls
      .map((b) => ({ id: b.id, x: b.x, y: b.y, pocketed: Boolean(b.pocketed), visible: b.visible !== false }))
      .sort((a, b) => a.id - b.id)
  };
}

function playUntilRest(table, strike) {
  const started = createInFlightShot({
    table: clonePhysicalTable(table),
    strike,
    preShotContext: { tableHash: 'parity' },
    shotId: 'parity'
  });
  assert.equal(started.ok, true, (started.errors || []).join(','));
  const ran = runFlightUntilRest(started.flight);
  assert.equal(ran.ok, true, ran.reason || 'flight-failed');
  return summarize(started.flight);
}

function playAtRate(table, strike, hz) {
  const started = createInFlightShot({
    table: clonePhysicalTable(table),
    strike,
    preShotContext: { tableHash: 'parity' },
    shotId: 'parity-rate'
  });
  assert.equal(started.ok, true, (started.errors || []).join(','));
  const clock = { lastTimestamp: null, pendingMs: 0 };
  const dt = 1000 / hz;
  let t = 0;
  let guard = 0;
  while (!started.flight.completed && guard < 20000) {
    t += dt;
    const { steps } = takePhysicsSteps(clock, t, 1);
    for (let i = 0; i < steps && !started.flight.completed; i += 1) {
      stepFlightFrame(started.flight);
    }
    guard += 1;
  }
  assert.equal(started.flight.completed, true, `${hz} Hz run did not finish`);
  return summarize(started.flight);
}

function browserResults(engine, shots, rates) {
  const result = spawnSync(
    'python',
    [join(here, 'shot-parity-browser.py')],
    {
      encoding: 'utf8',
      timeout: 600000,
      maxBuffer: 64 * 1024 * 1024,
      input: JSON.stringify({ engine, shots, rates })
    }
  );
  if (result.status !== 0) {
    throw new Error(`${engine} shot replay failed: ${result.stderr || result.stdout}`);
  }
  return JSON.parse(result.stdout);
}

function maxPositionDelta(a, b) {
  let max = Math.abs(a.cue.x - b.cue.x);
  max = Math.max(max, Math.abs(a.cue.y - b.cue.y));
  assert.equal(a.balls.length, b.balls.length);
  for (let i = 0; i < a.balls.length; i += 1) {
    assert.equal(a.balls[i].id, b.balls[i].id);
    max = Math.max(max, Math.abs(a.balls[i].x - b.balls[i].x), Math.abs(a.balls[i].y - b.balls[i].y));
  }
  return max;
}

function assertSameOutcome(actual, expected, label) {
  assert.equal(actual.frames, expected.frames, `${label} frames`);
  assert.deepEqual(actual.pocketed, expected.pocketed, `${label} pocketed`);
  assert.equal(actual.cueVisible, expected.cueVisible, `${label} cue visible`);
  assert.deepEqual(actual.collisions, expected.collisions, `${label} collision order`);
  assert.equal(actual.cue.visible, expected.cue.visible, `${label} cue visibility`);
  for (let i = 0; i < expected.balls.length; i += 1) {
    assert.equal(actual.balls[i].pocketed, expected.balls[i].pocketed, `${label} ball ${expected.balls[i].id} pocketed`);
    assert.equal(actual.balls[i].visible, expected.balls[i].visible, `${label} ball ${expected.balls[i].id} visible`);
  }
  const delta = maxPositionDelta(actual, expected);
  assert.ok(delta <= POSITION_TOLERANCE, `${label} position delta ${delta}`);
  return delta;
}

describe('recorded shots match across runtimes and frame rates', () => {
  it('keeps pocketed balls and collision order exact across 100 varied shots', () => {
    const planned = buildShots();
    assert.ok(planned.length >= 100, `expected at least 100 shots, got ${planned.length}`);
    assert.ok(planned.filter((shot) => shot.power >= 0.85).length >= 40, 'expected many hard breaks');
    for (const game of GAMES) {
      assert.ok(planned.some((shot) => shot.game === game), `missing ${game}`);
    }

    const shots = planned.map(recordShot);
    const node = shots.map((shot) => ({
      name: shot.name,
      rest: playUntilRest(shot.table, shot.strike)
    }));

    const rateShots = shots.slice(0, 4);
    for (const shot of rateShots) {
      const rest = playUntilRest(shot.table, shot.strike);
      for (const hz of RATES) {
        assertSameOutcome(playAtRate(shot.table, shot.strike, hz), rest, `Node ${shot.name} at ${hz} Hz`);
      }
    }

    let worst = 0;
    for (const engine of BROWSERS) {
      const browser = browserResults(engine, shots, []);
      assert.equal(browser.length, node.length, `${engine} shot count`);
      for (let i = 0; i < node.length; i += 1) {
        assert.equal(browser[i].name, node[i].name);
        worst = Math.max(worst, assertSameOutcome(browser[i].rest, node[i].rest, `${engine} ${node[i].name}`));
      }

      const rateBrowser = browserResults(engine, rateShots, RATES);
      for (let i = 0; i < rateShots.length; i += 1) {
        for (const hz of RATES) {
          worst = Math.max(
            worst,
            assertSameOutcome(
              rateBrowser[i].rates[String(hz)],
              node[i].rest,
              `${engine} ${rateShots[i].name} at ${hz} Hz`
            )
          );
        }
      }
    }
    assert.ok(worst <= POSITION_TOLERANCE);
  });
});
