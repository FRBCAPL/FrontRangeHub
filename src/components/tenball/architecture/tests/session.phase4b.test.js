/**
 * Phase 4B — shot lifecycle + headless physics coordination (production session module).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { writeTestReport } from './fixtureOutput.js';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createGameSession,
  createCommandEnvelope,
  COMMAND_TYPES,
  SESSION_LIFECYCLE,
  SESSION_EVENT_TYPES,
  REJECT_REASONS,
  resolveStrikeFromIntent,
  validateShotIntent
} from '../../session/index.js';
import {
  createInFlightShot,
  stepFlightFrame,
  runFlightUntilRest,
  finalizeFlightResult,
  capturePreShotContext
} from '../../session/shotExecution.js';
import {
  PHYSICS_ENGINE_VERSION,
  hashTableState,
  LIVE_SUBSTEPS
} from '../../engine/poolPhysics.js';
import { assertSerializable } from '../../rules/index.js';

const DISCIPLINES = ['nineball', 'tenball', 'eightball', 'onepocket'];

function cmd(partial) {
  return createCommandEnvelope({
    commandId: partial.commandId || `c_${Math.random().toString(36).slice(2)}`,
    type: partial.type,
    expectedStateVersion: partial.expectedStateVersion,
    payload: partial.payload || {}
  });
}

function host() {
  return { actorId: 'host', allowSystem: true, adapter: 'test' };
}

function p1() {
  return { actorId: 'p1', adapter: 'local' };
}

function p2() {
  return { actorId: 'p2', adapter: 'local' };
}

function boot(discipline = 'nineball') {
  const session = createGameSession({
    discipline,
    players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
  });
  assert.equal(
    session.dispatch(
      cmd({
        type: COMMAND_TYPES.START_MATCH,
        expectedStateVersion: 0,
        payload: discipline === 'onepocket' ? { choosePocket: 'top-right' } : {}
      }),
      host()
    ).ok,
    true
  );
  return session;
}

function intentAndBegin(session, intentPartial = {}) {
  const v = session.getSnapshot().stateVersion;
  const intent = {
    angle: 0,
    power: 0.55,
    english: 0,
    englishDirection: 90,
    timingOffset: 0,
    ...intentPartial
  };
  assert.equal(
    session.dispatch(
      cmd({
        type: COMMAND_TYPES.SUBMIT_SHOT_INTENT,
        expectedStateVersion: v,
        payload: intent
      }),
      p1()
    ).ok,
    true
  );
  const v2 = session.getSnapshot().stateVersion;
  const began = session.dispatch(
    cmd({ type: COMMAND_TYPES.BEGIN_SHOT, expectedStateVersion: v2 }),
    p1()
  );
  assert.equal(began.ok, true, began.errors?.join(','));
  return began;
}

describe('Phase 4B physical table initialization', () => {
  for (const d of DISCIPLINES) {
    it(`initializes rack balls for ${d}`, () => {
      const session = boot(d);
      const snap = session.getSnapshot();
      assert.ok(snap.table.balls.length >= 9);
      assert.equal(snap.table.cueBall.visible, true);
      assert.equal(snap.table.physicsEngineVersion, PHYSICS_ENGINE_VERSION);
      assertSerializable(snap.table);
    });
  }
});

describe('Phase 4B shot intent & resolved strike', () => {
  it('accepts valid intent and rejects client velocities', () => {
    assert.equal(validateShotIntent({ angle: 1, power: 0.5, vx: 1 }).ok, false);
    const r = resolveStrikeFromIntent({
      angle: 0,
      power: 0.5,
      english: 0,
      englishDirection: 90,
      timingOffset: 0
    });
    assert.equal(r.ok, true);
    assert.ok(Number.isFinite(r.strike.vx));
    assert.equal(r.strike.temporary, true);
    assert.equal(r.strike.notForCompetitiveAuthority, true);
  });

  it('rejects NaN intent parameters', () => {
    const session = boot();
    const bad = session.dispatch(
      cmd({
        type: COMMAND_TYPES.SUBMIT_SHOT_INTENT,
        expectedStateVersion: session.getSnapshot().stateVersion,
        payload: { angle: NaN, power: 0.5 }
      }),
      p1()
    );
    assert.equal(bad.ok, false);
  });

  it('rejects Infinity resolved path via invalid power', () => {
    assert.equal(validateShotIntent({ angle: 0, power: Infinity }).ok, false);
  });
});

describe('Phase 4B shot lifecycle & overlapping protection', () => {
  it('transitions intent_accepted → shot_in_flight → settled (4C auto-settle)', () => {
    const session = boot('nineball');
    const events = [];
    session.subscribe((e) => events.push(e.type));
    intentAndBegin(session, { angle: 0, power: 0.4 });
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
    const done = session.runPhysicsUntilRest();
    assert.equal(done.ok, true, done.reason);
    const life = session.getSnapshot().lifecycle;
    assert.ok(
      [
        SESSION_LIFECYCLE.RACK_ACTIVE,
        SESSION_LIFECYCLE.AWAITING_DECISION,
        SESSION_LIFECYCLE.GAME_COMPLETE
      ].includes(life),
      `unexpected lifecycle ${life}`
    );
    assert.ok(events.includes(SESSION_EVENT_TYPES.SHOT_BEGAN));
    assert.ok(events.includes(SESSION_EVENT_TYPES.PHYSICAL_SHOT_COMPLETED));
    assert.ok(events.includes(SESSION_EVENT_TYPES.SETTLEMENT_HANDOFF_READY));
    assert.ok(events.includes(SESSION_EVENT_TYPES.SETTLEMENT_COMMITTED));
  });

  it('rejects overlapping SUBMIT/BEGIN during flight', () => {
    const session = boot();
    intentAndBegin(session, { angle: 0, power: 0.35 });
    const v = session.getSnapshot().stateVersion;
    const overlap = session.dispatch(
      cmd({
        type: COMMAND_TYPES.SUBMIT_SHOT_INTENT,
        expectedStateVersion: v,
        payload: { angle: 1, power: 0.2 }
      }),
      p1()
    );
    assert.equal(overlap.ok, false);
    assert.equal(overlap.reason, REJECT_REASONS.SHOT_IN_PROGRESS);
  });

  it('rejects wrong player BEGIN_SHOT', () => {
    const session = boot();
    const v = session.getSnapshot().stateVersion;
    session.dispatch(
      cmd({
        type: COMMAND_TYPES.SUBMIT_SHOT_INTENT,
        expectedStateVersion: v,
        payload: { angle: 0, power: 0.4 }
      }),
      p1()
    );
    const bad = session.dispatch(
      cmd({
        type: COMMAND_TYPES.BEGIN_SHOT,
        expectedStateVersion: session.getSnapshot().stateVersion
      }),
      p2()
    );
    assert.equal(bad.ok, false);
    assert.equal(bad.reason, REJECT_REASONS.WRONG_TURN);
  });
});

describe('Phase 4B incremental vs headless equivalence', () => {
  it('produces identical table hash under identical intent and table', () => {
    // createRack uses Math.random jitter — share one frozen table across both runs.
    const template = boot('nineball');
    const frozenTable = JSON.parse(JSON.stringify(template.getSnapshot().table));
    const rules = template.getSnapshot().rules;
    const intent = {
      angle: 0.15,
      power: 0.42,
      english: 0.2,
      englishDirection: 45,
      timingOffset: 0,
      call: { ballId: null, pocketId: null }
    };
    const strike = resolveStrikeFromIntent(intent);
    assert.equal(strike.ok, true);

    const prep = (shotId) => {
      const table = JSON.parse(JSON.stringify(frozenTable));
      const pre = capturePreShotContext({
        shotId,
        rules,
        intent,
        table,
        strike: strike.strike
      });
      return createInFlightShot({
        table,
        strike: strike.strike,
        preShotContext: pre,
        shotId
      });
    };

    const a = prep('eq-a');
    const b = prep('eq-b');
    assert.equal(a.ok && b.ok, true);
    while (!a.flight.completed) {
      const st = stepFlightFrame(a.flight);
      assert.equal(st.ok, true, st.reason);
    }
    const head = runFlightUntilRest(b.flight);
    assert.equal(head.ok, true);
    const fa = finalizeFlightResult(a.flight);
    const fb = finalizeFlightResult(b.flight);
    assert.equal(fa.ok && fb.ok, true);
    assert.equal(fa.tableHash, fb.tableHash);
    assert.equal(fa.frames, fb.frames);
  });
});

describe('Phase 4B PhysicalShotResult sensors', () => {
  it('records first contact, cushions, pockets, scratch capability', () => {
    const session = boot('nineball');
    // Soft straight-ish into rack
    intentAndBegin(session, { angle: 0, power: 0.65, timingOffset: 0 });
    const done = session.runPhysicsUntilRest();
    assert.equal(done.ok, true);
    const physical = session.getSnapshot().lastPhysicalResult.physical;
    assert.equal(physical.physicsEngineVersion, PHYSICS_ENGINE_VERSION);
    assert.equal(physical.subSteps, LIVE_SUBSTEPS);
    assert.ok(physical.frames > 0);
    assert.ok(typeof physical.contactMade === 'boolean');
    assert.ok(Array.isArray(physical.objectCushionIds));
    assert.ok(Array.isArray(physical.pocketed));
    // Phase 4C clears handoff after atomic settle; physical result + settle remain.
    assert.equal(session.getSettlementHandoff(), null);
    assert.ok(session.getSnapshot().lastPhysicalResult.preShotContext.shotId);
    assert.ok(session.getSnapshot().settledShotCount >= 1);
  });

  it('preserves immutable pre-shot context', () => {
    const session = boot();
    intentAndBegin(session, { angle: 0.2, power: 0.5 });
    session.runPhysicsUntilRest();
    const ctx = session.getSnapshot().lastPhysicalResult.preShotContext;
    assert.throws(() => {
      ctx.intent.power = 99;
    });
  });
});

describe('Phase 4B exactly-once completion & faults', () => {
  it('duplicate finalize is prevented via lifecycle', () => {
    const session = boot();
    intentAndBegin(session, { angle: 0, power: 0.3 });
    const first = session.runPhysicsUntilRest();
    assert.equal(first.ok, true);
    const second = session.runPhysicsUntilRest();
    assert.equal(second.ok, false);
  });

  it('step-limit failure yields simulation_fault with diagnostics', () => {
    const session = boot();
    intentAndBegin(session, { angle: 0, power: 0.8 });
    const fail = session.runPhysicsUntilRest({ maxFrames: 1 });
    assert.equal(fail.ok, false);
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.SIMULATION_FAULT);
    assert.ok(session.getSnapshot().lastSimulationFault);
    assert.equal(session.getSnapshot().lastSimulationFault.reason, 'step-limit');
    assert.ok(session.getSnapshot().lastSimulationFault.preShotContext);
  });

  it('ACK_SIMULATION_FAULT restores pre-shot table', () => {
    const session = boot();
    const before = hashTableState(
      structuredCue(session),
      session.getSnapshot().table.balls.map((b) => ({ ...b }))
    );
    intentAndBegin(session, { angle: 0, power: 0.7 });
    session.runPhysicsUntilRest({ maxFrames: 2 });
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.SIMULATION_FAULT);
    const ack = session.dispatch(
      cmd({
        type: COMMAND_TYPES.ACK_SIMULATION_FAULT,
        expectedStateVersion: session.getSnapshot().stateVersion
      }),
      host()
    );
    assert.equal(ack.ok, true);
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
    const after = hashTableState(
      structuredCue(session),
      session.getSnapshot().table.balls.map((b) => ({ ...b }))
    );
    assert.equal(after, before);
  });
});

function structuredCue(session) {
  const c = session.getSnapshot().table.cueBall;
  return { ...c };
}

describe('Phase 4B isolation & immutability', () => {
  it('keeps separate sessions independent', () => {
    const a = boot('tenball');
    const b = boot('tenball');
    intentAndBegin(a, { angle: 0, power: 0.5 });
    a.runPhysicsUntilRest();
    assert.equal(b.getSnapshot().lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
    assert.equal(b.getSnapshot().lastPhysicalResult, null);
  });

  it('snapshot table is frozen', () => {
    const session = boot();
    const snap = session.getSnapshot();
    assert.throws(() => {
      snap.table.balls[0].x = -1;
    });
  });
});

describe('Phase 4B representative shots & performance', () => {
  const cases = [
    { name: 'straight', angle: 0, power: 0.45 },
    { name: 'cut', angle: -0.35, power: 0.4 },
    { name: 'bankish', angle: 0.9, power: 0.55 },
    { name: 'draw', angle: 0, power: 0.5, english: 0.6, englishDirection: 270 },
    { name: 'follow', angle: 0, power: 0.5, english: 0.6, englishDirection: 90 },
    { name: 'spin', angle: 0.1, power: 0.48, english: 0.7, englishDirection: 0 }
  ];

  for (const c of cases) {
    it(`completes ${c.name} shot headless`, () => {
      const session = boot('eightball');
      intentAndBegin(session, c);
      const done = session.runPhysicsUntilRest();
      assert.equal(done.ok, true, `${c.name}: ${done.reason}`);
      assert.ok(done.frames > 0);
    });
  }

  it('measures full-rack break headless performance (actual)', () => {
    const session = boot('eightball');
    intentAndBegin(session, { angle: 0, power: 0.95, timingOffset: 0 });
    const t0 = performance.now();
    const done = session.runPhysicsUntilRest();
    const wallMs = performance.now() - t0;
    assert.equal(done.ok, true);
    const report = {
      capturedAt: new Date().toISOString(),
      node: process.version,
      platform: `${process.platform} ${process.arch}`,
      physicsEngineVersion: PHYSICS_ENGINE_VERSION,
      discipline: 'eightball',
      shot: 'full-rack-break-ish',
      frames: done.frames,
      sessionReportedElapsedMs: done.elapsedMs,
      wallClockMs: wallMs,
      notes: [
        'Actual measurement on this machine — not an estimate',
        'Orchestration includes session finalize + immutable snapshot clone',
        'Temporary policy: local-deterministic (no Math.random jitter)'
      ]
    };
    const out = join(
      dirname(fileURLToPath(import.meta.url)),
      '../fixtures/phase4b-perf-break.json'
    );
    writeTestReport(out, `${JSON.stringify(report, null, 2)}\n`);
    assert.ok(wallMs > 0);
    assert.ok(done.frames > 10);
  });
});

describe('Phase 4B/4C settlement handoff boundary', () => {
  it('applies rules settlement after physical complete; CLEAR bypass retired', () => {
    const session = createGameSession({
      discipline: 'nineball',
      matchSeed: 'phase4b-settlement-handoff',
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    assert.equal(
      session.dispatch(
        cmd({
          type: COMMAND_TYPES.START_MATCH,
          expectedStateVersion: 0,
          payload: {}
        }),
        host()
      ).ok,
      true
    );
    const shooterBefore = session.getSnapshot().rules.shooter;
    intentAndBegin(session, { angle: 0, power: 0.5 });
    const done = session.runPhysicsUntilRest();
    assert.equal(done.ok, true, done.reason);
    // Miss / foul on open break typically switches shooter — rules must have been applied.
    assert.notEqual(session.getSnapshot().rules.stateVersion, 0);
    assert.equal(session.getSettlementHandoff(), null);
    assert.ok(session._internal.hasSettledShotId(done.shotId));
    // Temporary 4B CLEAR bypass must not remain a normal gameplay command.
    const cleared = session.dispatch(
      cmd({
        type: 'CLEAR_SETTLEMENT_HANDOFF',
        expectedStateVersion: session.getSnapshot().stateVersion
      }),
      host()
    );
    assert.equal(cleared.ok, false);
    assert.equal(cleared.reason, REJECT_REASONS.RETIRED_COMMAND);
    // Shooter may stay or switch depending on outcome; lifecycle must be playable/terminal.
    const life = session.getSnapshot().lifecycle;
    assert.ok(
      [
        SESSION_LIFECYCLE.RACK_ACTIVE,
        SESSION_LIFECYCLE.AWAITING_DECISION,
        SESSION_LIFECYCLE.GAME_COMPLETE
      ].includes(life)
    );
    void shooterBefore;
  });
});
