/**
 * Phase 5 — reproducibility: seeded RNG streams, racks, resolved-strike physics.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSessionRngBundle,
  describeReproducibilityTuple,
  deriveStreamSeed,
  mulberry32,
  SESSION_RNG_VERSION,
  STREAM_IDS
} from '../../session/rng/sessionRng.js';
import { createInitialPhysicalTable } from '../../session/physicalTable.js';
import { hashTableState } from '../../engine/poolPhysics.js';
import { createGameSession } from '../../session/createGameSession.js';
import {
  COMMAND_TYPES,
  createCommandEnvelope,
  SESSION_LIFECYCLE
} from '../../session/contracts.js';
import { reproducePhysicalShot } from '../../session/shotExecution.js';
import { SHIPPING_LOCAL_PROFILE } from '../../session/shotPolicyBoundary.js';
import { planComputerShot } from '../../computerOpponent.js';

const SEED = 'phase5-repro-seed-001';
const DISCIPLINES = ['tenball', 'nineball', 'eightball', 'onepocket'];

function tableHash(table) {
  return hashTableState(table.cueBall, table.balls);
}

function dispatch(session, type, payload = {}, actorId = 'host') {
  const snap = session.getSnapshot();
  return session.dispatch(
    createCommandEnvelope({
      commandId: `p5_${type}_${snap.stateVersion}`,
      type,
      expectedStateVersion: snap.stateVersion,
      payload
    }),
    { actorId, allowSystem: true, adapter: 'phase5-test' }
  );
}

describe('Phase 5 — RNG streams', () => {
  it('documents versioned algorithm and independent stream seeds', () => {
    assert.equal(SESSION_RNG_VERSION, '5.0');
    assert.deepEqual([...STREAM_IDS].sort(), ['ai', 'match', 'rack', 'strike'].sort());
    const a = deriveStreamSeed(SEED, 'rack');
    const b = deriveStreamSeed(SEED, 'strike');
    const c = deriveStreamSeed(SEED, 'ai');
    assert.notEqual(a, b);
    assert.notEqual(b, c);
    assert.equal(deriveStreamSeed(SEED, 'rack'), a);
  });

  it('mulberry32 is deterministic', () => {
    const r1 = mulberry32(42);
    const r2 = mulberry32(42);
    const seq1 = [r1(), r1(), r1()];
    const seq2 = [r2(), r2(), r2()];
    assert.deepEqual(seq1, seq2);
  });

  it('draws on one stream do not advance another', () => {
    const bundle = createSessionRngBundle(SEED);
    const strikeA = bundle.streams.strike();
    const rackBefore = bundle.drawCounts.rack;
    const aiBefore = bundle.drawCounts.ai;
    bundle.streams.strike();
    bundle.streams.strike();
    assert.equal(bundle.drawCounts.rack, rackBefore);
    assert.equal(bundle.drawCounts.ai, aiBefore);
    assert.equal(typeof strikeA, 'number');
    assert.ok(strikeA >= 0 && strikeA < 1);
  });

  it('reproducibility tuple is stable and includes physics/policy/rng', () => {
    const t = describeReproducibilityTuple({ matchSeed: SEED, discipline: 'tenball' });
    assert.equal(t.phase, '5');
    assert.equal(t.rng.version, SESSION_RNG_VERSION);
    assert.ok(t.physics);
    assert.ok(t.tableConfig);
    assert.ok(t.rackGeneration);
    assert.ok(t.shotExecution);
    assert.ok(t.shippingLocalPolicy);
    assert.ok(t.settleShot);
    assert.ok(t.decisionSettlement);
    assert.ok(t.matchLifecycle);
    assert.ok(t.tablePlacement);
    assert.ok(t.sessionContract);
    assert.equal(t.matchSeed, SEED);
  });
});

describe('Phase 5 — seeded racks (all disciplines)', () => {
  for (const discipline of DISCIPLINES) {
    it(`${discipline}: identical seed → identical rack hash`, () => {
      const r1 = createSessionRngBundle(SEED).streams.rack;
      const r2 = createSessionRngBundle(SEED).streams.rack;
      const t1 = createInitialPhysicalTable(discipline, { random: r1 });
      const t2 = createInitialPhysicalTable(discipline, { random: r2 });
      assert.equal(tableHash(t1), tableHash(t2));
    });

    it(`${discipline}: different seeds → different racks (almost surely)`, () => {
      const t1 = createInitialPhysicalTable(discipline, {
        random: createSessionRngBundle(`${SEED}-a`).streams.rack
      });
      const t2 = createInitialPhysicalTable(discipline, {
        random: createSessionRngBundle(`${SEED}-b`).streams.rack
      });
      assert.notEqual(tableHash(t1), tableHash(t2));
    });
  }
});

describe('Phase 5 — resolved-strike physical reproduction', () => {
  it('same table + resolved strike → same post-shot hash (incremental vs run-to-rest)', () => {
    const session = createGameSession({
      discipline: 'tenball',
      matchSeed: SEED,
      policyProfile: SHIPPING_LOCAL_PROFILE,
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'human' }
      ]
    });
    assert.equal(dispatch(session, COMMAND_TYPES.START_MATCH, { breakerSeat: 1 }).ok, true);
    let snap = session.getSnapshot();
    assert.equal(snap.lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);

    const intent = {
      angle: 0,
      power: 0.55,
      english: 0,
      englishDirection: 90,
      timingOffset: 0,
      call: { ballId: 1, pocketId: 'top-right' },
      isPushOut: false
    };
    assert.equal(dispatch(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, intent, 'p1').ok, true);
    const began = dispatch(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1');
    assert.equal(began.ok, true);
    const recorded = session.getLastResolvedStrike();
    assert.ok(recorded?.strike);
    assert.ok(recorded.tableHashBefore);
    assert.ok(recorded.tableBefore);

    // Headless run-to-rest via session
    const untilRest = session.runPhysicsUntilRest();
    assert.equal(untilRest.ok, true);
    snap = session.getSnapshot();
    const afterSession = snap.lastPhysicalResult?.tableHash
      || tableHash(snap.table);

    // Reproduce from recorded table + strike only (no policy / AI / meter)
    const repro = reproducePhysicalShot({
      table: recorded.tableBefore,
      strike: recorded.strike
    });
    assert.equal(repro.ok, true, JSON.stringify(repro.errors));
    assert.equal(repro.tableHashBefore, recorded.tableHashBefore);
    assert.equal(repro.tableHashAfter, afterSession);
  });

  it('stepPhysicsFrame N times matches runPhysicsUntilRest for same strike', () => {
    const mk = () => createGameSession({
      discipline: 'nineball',
      matchSeed: `${SEED}-step`,
      policyProfile: SHIPPING_LOCAL_PROFILE,
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'human' }
      ]
    });
    const intent = {
      angle: -0.08,
      power: 0.4,
      english: 0,
      englishDirection: 90,
      timingOffset: 0,
      isPushOut: false
    };

    const a = mk();
    dispatch(a, COMMAND_TYPES.START_MATCH, { breakerSeat: 1 });
    dispatch(a, COMMAND_TYPES.SUBMIT_SHOT_INTENT, intent, 'p1');
    dispatch(a, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1');
    // Presentation path: bridge claims animation owner and steps frames (same API as browser rAF).
    a.claimAnimationOwner('test-a');
    let frames = 0;
    while (a.getLifecycle() === SESSION_LIFECYCLE.SHOT_IN_FLIGHT && frames < 20000) {
      a.stepPhysicsFrame({ ownerId: 'test-a' });
      frames += 1;
    }
    a.releaseAnimationOwner('test-a');
    const snapA = a.getSnapshot();
    const hashA = snapA.lastPhysicalResult?.tableHash;

    const b = mk();
    dispatch(b, COMMAND_TYPES.START_MATCH, { breakerSeat: 1 });
    dispatch(b, COMMAND_TYPES.SUBMIT_SHOT_INTENT, intent, 'p1');
    dispatch(b, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1');
    const ran = b.runPhysicsUntilRest();
    assert.equal(ran.ok, true);
    const snapB = b.getSnapshot();
    const hashB = snapB.lastPhysicalResult?.tableHash;
    assert.equal(hashA, hashB);
    assert.equal(snapA.lifecycle, snapB.lifecycle);
    assert.equal(snapA.rules?.shooter, snapB.rules?.shooter);
    assert.equal(snapA.rules?.stateVersion, snapB.rules?.stateVersion);
    assert.deepEqual(snapA.match?.wins || null, snapB.match?.wins || null);
    assert.equal(snapA.pendingDecision?.kind || null, snapB.pendingDecision?.kind || null);
    assert.ok(frames > 0);
  });
});

describe('Phase 5 — seeded rules and match outcomes', () => {
  it('identical seed + intents → same table, scores, fouls, decisions, progression', () => {
    const intent = {
      angle: 0.12,
      power: 0.62,
      english: 0,
      englishDirection: 90,
      timingOffset: 0,
      call: { ballId: 1, pocketId: 'top-right' },
      isPushOut: false
    };
    const run = () => {
      const session = createGameSession({
        discipline: 'tenball',
        matchSeed: `${SEED}-rules`,
        policyProfile: SHIPPING_LOCAL_PROFILE,
        players: [
          { id: 'p1', seat: 1, controller: 'human' },
          { id: 'p2', seat: 2, controller: 'human' }
        ]
      });
      assert.equal(dispatch(session, COMMAND_TYPES.START_MATCH, { breakerSeat: 1 }).ok, true);
      assert.equal(dispatch(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, intent, 'p1').ok, true);
      assert.equal(dispatch(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1').ok, true);
      assert.equal(session.runPhysicsUntilRest().ok, true);
      const snap = session.getSnapshot();
      return {
        tableHash: snap.lastPhysicalResult?.tableHash || tableHash(snap.table),
        lifecycle: snap.lifecycle,
        shooter: snap.rules?.shooter ?? null,
        rulesStateVersion: snap.rules?.stateVersion ?? null,
        foul: snap.rules?.foul ?? snap.lastSettlement?.foul ?? null,
        scores: {
          p1: snap.rules?.scores?.[1] ?? snap.match?.wins?.[1] ?? 0,
          p2: snap.rules?.scores?.[2] ?? snap.match?.wins?.[2] ?? 0
        },
        wins: snap.match?.wins ? { ...snap.match.wins } : null,
        pendingDecisionKind: snap.pendingDecision?.kind ?? null,
        pendingDecisionTo: snap.pendingDecision?.toPlayer ?? null
      };
    };
    assert.deepEqual(run(), run());
  });
});

describe('Phase 5 — seeded AI planner', () => {
  it('identical AI stream → identical plan angles', () => {
    const table = createInitialPhysicalTable('tenball', {
      random: createSessionRngBundle(SEED).streams.rack
    });
    const args = {
      cue: table.cueBall,
      balls: table.balls,
      ballInHand: false,
      isBreakShot: true,
      pushOutAvailable: false
    };
    const p1 = planComputerShot({
      ...args,
      random: createSessionRngBundle(SEED).streams.ai
    });
    const p2 = planComputerShot({
      ...args,
      random: createSessionRngBundle(SEED).streams.ai
    });
    assert.ok(p1);
    assert.equal(p1.aimAngle, p2.aimAngle);
    assert.equal(p1.power, p2.power);
    if (p1.cue && p2.cue) {
      assert.equal(p1.cue.x, p2.cue.x);
      assert.equal(p1.cue.y, p2.cue.y);
    }
  });
});

describe('Phase 5 — match init / session seed', () => {
  it('session snapshot exposes matchSeed and reproducibility tuple', () => {
    const session = createGameSession({
      discipline: 'eightball',
      matchSeed: SEED,
      policyProfile: SHIPPING_LOCAL_PROFILE
    });
    const snap = session.getSnapshot();
    assert.equal(snap.matchSeed, createSessionRngBundle(SEED).matchSeed);
    assert.equal(snap.reproducibility.rng.version, SESSION_RNG_VERSION);
    assert.equal(session.getMatchSeed(), snap.matchSeed);
  });

  it('match stream coin sides are reproducible', () => {
    const sides = (seed) => {
      const r = createSessionRngBundle(seed).streams.match;
      return [r() < 0.5 ? 'H' : 'T', r() < 0.5 ? 'H' : 'T', r() < 0.5 ? '1' : '2'];
    };
    assert.deepEqual(sides(SEED), sides(SEED));
  });
});
