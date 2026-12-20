/**
 * Phase 2B — compare Phase 1 embedded physics (worktree baseline) vs extracted engine.
 * Validation-only modules; production gameplay untouched by this file.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { writeTestReport } from './fixtureOutput.js';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as extracted from '../../engine/poolPhysics.js';
import * as phase1 from '../validation/phase1EmbeddedPhysics.generated.js';

const here = dirname(fileURLToPath(import.meta.url));

/** Exact table-hash match required for extraction parity (same IEEE path). */
const REQUIRE_EXACT_HASH = true;
/** If exact hash fails, report positions within this epsilon (table units). */
const POS_EPSILON = 1e-4;

function makeCue(x, y) {
  return {
    x, y, vx: 0, vy: 0, visible: true, isMoving: false,
    spinX: 0, spinY: 0, spinFollow: 0, spinSide: 0,
    rotation: 0, rotationSpeed: 0
  };
}

function makeBall(id, x, y) {
  return {
    id, x, y, vx: 0, vy: 0, visible: true, pocketed: false,
    wasPocketedBeforeShot: false, isMoving: false,
    spinX: 0, spinY: 0, rotation: 0, rotationSpeed: 0
  };
}

function cloneState(cue, balls) {
  return {
    cue: { ...cue },
    balls: balls.map((b) => ({ ...b }))
  };
}

function runBoth(label, setup) {
  const a0 = cloneState(setup.cue, setup.balls);
  const b0 = cloneState(setup.cue, setup.balls);
  phase1.applyStrike(a0.cue, setup.strike);
  extracted.applyStrike(b0.cue, setup.strike);

  const t0 = performance.now();
  const r1 = phase1.simulateUntilRest(a0.cue, a0.balls);
  const t1 = performance.now();
  const r2 = extracted.simulateUntilRest(b0.cue, b0.balls);
  const t2 = performance.now();

  const hash1 = phase1.hashTableState(a0.cue, a0.balls);
  const hash2 = extracted.hashTableState(b0.cue, b0.balls);

  const pocketed1 = a0.balls.filter((b) => b.pocketed).map((b) => b.id).sort((x, y) => x - y);
  const pocketed2 = b0.balls.filter((b) => b.pocketed).map((b) => b.id).sort((x, y) => x - y);

  const firstContacts1 = r1.events.filter((e) => e.type === 'first-contact').map((e) => e.ballId);
  const firstContacts2 = r2.events.filter((e) => e.type === 'first-contact').map((e) => e.ballId);

  const collisions1 = r1.events.filter((e) => e.type === 'collision').map((e) => `${e.a}-${e.b}`);
  const collisions2 = r2.events.filter((e) => e.type === 'collision').map((e) => `${e.a}-${e.b}`);

  let maxPosDelta = 0;
  maxPosDelta = Math.max(
    maxPosDelta,
    Math.hypot(a0.cue.x - b0.cue.x, a0.cue.y - b0.cue.y)
  );
  a0.balls.forEach((ball, i) => {
    const other = b0.balls[i];
    maxPosDelta = Math.max(maxPosDelta, Math.hypot(ball.x - other.x, ball.y - other.y));
  });

  return {
    label,
    hashMatch: hash1 === hash2,
    hash1,
    hash2,
    frames1: r1.frames,
    frames2: r2.frames,
    ms1: t1 - t0,
    ms2: t2 - t1,
    pocketed1,
    pocketed2,
    firstBallHit1: r1.firstBallHit,
    firstBallHit2: r2.firstBallHit,
    firstContacts1,
    firstContacts2,
    collisions1,
    collisions2,
    rail1: r1.railContact,
    rail2: r2.railContact,
    scratch1: r1.cueScratched,
    scratch2: r2.cueScratched,
    maxPosDelta,
    timedOut1: Boolean(r1.timedOut),
    timedOut2: Boolean(r2.timedOut)
  };
}

const SCENARIOS = [
  {
    id: 'straight-in-free',
    cue: makeCue(100, 150),
    balls: [],
    strike: { vx: 23, vy: 0 }
  },
  {
    id: 'straight-stun-object',
    cue: makeCue(400, 40),
    balls: [makeBall(1, 500, 40)],
    strike: { vx: 18, vy: 0 }
  },
  {
    id: 'thin-cut',
    cue: makeCue(350, 150),
    balls: [makeBall(3, 420, 118)],
    strike: { vx: 12, vy: -5 }
  },
  {
    id: 'bank-long-rail',
    cue: makeCue(200, 150),
    balls: [makeBall(2, 450, 80)],
    strike: { vx: 16, vy: -10 }
  },
  {
    id: 'draw',
    cue: makeCue(320, 150),
    balls: [makeBall(4, 400, 150)],
    strike: { vx: 14, vy: 0, spinFollow: -0.7 }
  },
  {
    id: 'follow',
    cue: makeCue(320, 150),
    balls: [makeBall(5, 400, 150)],
    strike: { vx: 14, vy: 0, spinFollow: 0.7 }
  },
  {
    id: 'english-side',
    cue: makeCue(300, 150),
    balls: [makeBall(6, 420, 150)],
    strike: { vx: 15, vy: 0, spinSide: 0.55 }
  },
  {
    id: 'combination',
    cue: makeCue(280, 150),
    balls: [makeBall(7, 360, 150), makeBall(8, 430, 150)],
    strike: { vx: 16, vy: 0 }
  },
  {
    id: 'scratch-path',
    cue: makeCue(80, 40),
    balls: [makeBall(9, 200, 40)],
    strike: { vx: 22, vy: -2 }
  },
  {
    id: 'slow-creep',
    cue: makeCue(100, 150),
    balls: [makeBall(10, 300, 28)],
    strike: { vx: 0.01, vy: 0 },
    // slow object separately
    post: (s) => {
      s.balls[0].vx = 0.6;
      s.balls[0].vy = 0.01;
      s.balls[0].isMoving = true;
    }
  },
  {
    id: 'cluster',
    cue: makeCue(300, 150),
    balls: [
      makeBall(1, 380, 150),
      makeBall(2, 395, 142),
      makeBall(3, 395, 158),
      makeBall(4, 410, 150)
    ],
    strike: { vx: 28, vy: 0 }
  },
  {
    id: 'near-jaw',
    cue: makeCue(450, 80),
    balls: [makeBall(11, 540, 40)],
    strike: { vx: 10, vy: -6 }
  },
  {
    id: 'extended-soft',
    cue: makeCue(120, 200),
    balls: [makeBall(12, 250, 180), makeBall(13, 300, 220)],
    strike: { vx: 8, vy: 3, spinSide: -0.25, spinFollow: 0.2 }
  },
  {
    id: 'full-rack-breakish',
    cue: makeCue(100, 150),
    balls: (() => {
      const apexX = 450;
      const apexY = 150;
      const s = 15 * 0.95;
      const balls = [];
      let id = 1;
      for (let row = 0; row < 5; row += 1) {
        for (let col = 0; col <= row; col += 1) {
          balls.push(makeBall(
            id,
            apexX + row * s,
            apexY - row * 15 * 0.48 + col * 15 * 0.95
          ));
          id += 1;
        }
      }
      return balls;
    })(),
    strike: { vx: 40, vy: 0.5 }
  }
];

const results = [];

describe('Phase 2B physics parity — Phase1 embedded vs extracted', () => {
  it('baseline source tags are present', () => {
    assert.equal(phase1.PHASE1_BASELINE_SOURCE, 'play-pool-arch-phase1-accepted');
    assert.equal(phase1.LIVE_SUBSTEPS, extracted.LIVE_SUBSTEPS);
    assert.equal(extracted.LIVE_SUBSTEPS, 16);
    assert.equal(extracted.PREDICT_SUBSTEPS, 20);
  });

  for (const scenario of SCENARIOS) {
    it(`parity: ${scenario.id}`, () => {
      const setup = {
        cue: { ...scenario.cue },
        balls: scenario.balls.map((b) => ({ ...b })),
        strike: { ...scenario.strike }
      };
      if (scenario.post) scenario.post(setup);

      const cmp = runBoth(scenario.id, setup);
      results.push(cmp);

      assert.equal(cmp.timedOut1, false, `${scenario.id} phase1 timed out`);
      assert.equal(cmp.timedOut2, false, `${scenario.id} extracted timed out`);

      if (scenario.id === 'full-rack-breakish') {
        // This fixture starts with neighbouring rack balls overlapping by 0.75 units.
        // Revision ad4932d2e intentionally stopped treating resting or separating
        // overlaps as collision impulses, which changes this overlapping layout
        // relative to the preserved Phase 1 engine. Exact extraction parity is
        // therefore not the acceptance rule for this scenario. The overlapping-rack
        // invariants are checked in hardening.physicsInvariants.test.js, and a
        // non-overlapping rack is still compared with Phase 1 below.
        assert.equal(cmp.firstBallHit2, 1, 'overlapping rack first contact remains the apex ball');
        return;
      }
      assert.deepEqual(cmp.pocketed1, cmp.pocketed2, `${scenario.id} pocketed ids`);
      assert.equal(cmp.firstBallHit1, cmp.firstBallHit2, `${scenario.id} firstBallHit`);
      assert.equal(cmp.scratch1, cmp.scratch2, `${scenario.id} scratch`);
      assert.equal(cmp.frames1, cmp.frames2, `${scenario.id} frame count`);
      assert.deepEqual(cmp.firstContacts1, cmp.firstContacts2, `${scenario.id} first-contact events`);
      assert.deepEqual(cmp.collisions1, cmp.collisions2, `${scenario.id} collision order`);
      assert.equal(cmp.rail1, cmp.rail2, `${scenario.id} railContact`);

      if (REQUIRE_EXACT_HASH) {
        assert.equal(cmp.hashMatch, true, `${scenario.id} hash mismatch\\nP1 ${cmp.hash1}\\nEX ${cmp.hash2}\\nmaxPosDelta=${cmp.maxPosDelta}`);
      } else {
        assert.ok(cmp.maxPosDelta <= POS_EPSILON, `${scenario.id} pos delta ${cmp.maxPosDelta}`);
      }
    });
  }

  it('parity: full rack with physically valid spacing matches Phase 1', () => {
    const spacing = 15.02;
    const balls = [];
    let id = 1;
    for (let row = 0; row < 5; row += 1) {
      for (let col = 0; col <= row; col += 1) {
        balls.push(makeBall(
          id,
          450 + row * spacing,
          150 - row * spacing * (0.48 / 0.95) + col * spacing
        ));
        id += 1;
      }
    }
    const cmp = runBoth('full-rack-valid-spacing', {
      cue: makeCue(100, 150),
      balls,
      strike: { vx: 40, vy: 0.5 }
    });
    assert.equal(cmp.timedOut1, false);
    assert.equal(cmp.timedOut2, false);
    assert.equal(cmp.frames1, cmp.frames2);
    assert.equal(cmp.firstBallHit1, cmp.firstBallHit2);
    assert.deepEqual(cmp.pocketed1, cmp.pocketed2);
    assert.deepEqual(cmp.collisions1, cmp.collisions2);
    assert.equal(cmp.hashMatch, true, `valid rack hash mismatch maxPosDelta=${cmp.maxPosDelta}`);
  });

  it('writes parity summary fixture', () => {
    const summary = {
      requireExactHash: REQUIRE_EXACT_HASH,
      posEpsilon: POS_EPSILON,
      extractedVersion: extracted.PHYSICS_ENGINE_VERSION,
      phase1Source: phase1.PHASE1_BASELINE_SOURCE,
      recordedAt: new Date().toISOString(),
      scenarios: results.map((r) => ({
        id: r.label,
        hashMatch: r.hashMatch,
        frames: r.frames1,
        maxPosDelta: r.maxPosDelta,
        msPhase1: Number(r.ms1.toFixed(3)),
        msExtracted: Number(r.ms2.toFixed(3)),
        pocketed: r.pocketed1,
        firstBallHit: r.firstBallHit1,
        scratch: r.scratch1
      })),
      allExact: results.every((r) => r.hashMatch)
    };
    writeTestReport(
      join(here, '..', 'fixtures', 'phase2b-parity-summary.json'),
      JSON.stringify(summary, null, 2)
    );
    assert.equal(results.length, SCENARIOS.length);
  });
});

describe('Phase 2B headless performance (extracted engine)', () => {
  it('full rack break completes under budget', () => {
    const scenario = SCENARIOS.find((s) => s.id === 'full-rack-breakish');
    const cue = { ...scenario.cue };
    const balls = scenario.balls.map((b) => ({ ...b }));
    extracted.applyStrike(cue, scenario.strike);
    const t0 = performance.now();
    const result = extracted.simulateUntilRest(cue, balls);
    const ms = performance.now() - t0;
    assert.equal(Boolean(result.timedOut), false);
    // Soft budget: instructional client; flag if > 2s headless on this machine.
    assert.ok(ms < 2000, `break took ${ms}ms`);
    writeTestReport(
      join(here, '..', 'fixtures', 'phase2b-perf-break.json'),
      JSON.stringify({
        ms: Number(ms.toFixed(2)),
        frames: result.frames,
        collisions: result.events.filter((e) => e.type === 'collision').length,
        at: new Date().toISOString()
      }, null, 2)
    );
  });
});

describe('Phase 2B host integration contract', () => {
  it('simulateFrame exposes events the React host consumes', () => {
    const cue = makeCue(300, 150);
    // Overlap cue/object so the first frame emits collision / first-contact.
    const balls = [makeBall(1, 308, 150)];
    extracted.applyStrike(cue, { vx: 8, vy: 0 });
    const frame = extracted.simulateFrame(cue, balls, { contactMade: false });
    const types = new Set(frame.events.map((e) => e.type));
    // Host maps: first-contact, object-cushion; also may see collision/pocket/scratch.
    assert.ok(types.has('first-contact') || types.has('collision'));
    assert.equal(typeof frame.allStopped, 'boolean');
    assert.equal(typeof frame.contactMade, 'boolean');
    assert.equal(typeof frame.railContact, 'boolean');
    assert.ok('cueRailBeforeContact' in frame);
    assert.ok(Array.isArray(frame.pocketedIds));
  });
});
