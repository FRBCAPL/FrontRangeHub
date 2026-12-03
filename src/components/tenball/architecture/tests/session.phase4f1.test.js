/**
 * Phase 4F.1 — shipping-local policy parity, BIH, fault recovery.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGameSession,
  createCommandEnvelope,
  COMMAND_TYPES,
  SESSION_CONTRACT_VERSION,
  SESSION_LIFECYCLE,
  REJECT_REASONS,
  createShippingLocalPolicy,
  legacyHandleShootStrikeReference,
  SHIPPING_LOCAL_PROFILE,
  TEMPORARY_POLICY_PROFILE,
  STRIKE_KIND,
  resolveStrikeFromIntent,
  validateShotIntent,
  validateCuePlacement,
  createLocalPlaySession,
  describeShippingVsSessionShotPolicy
} from '../../session/index.js';
import { SHOT_ANGLE_JITTER, SHOT_POWER_JITTER, MAX_SHOT_SPEED } from '../../constants.js';
import { attachTestHarness } from '../../session/testHarness.js';
import { FOUL_CODES } from '../../rules/index.js';

const EPS = 1e-12;

function seqRandom(values) {
  let i = 0;
  return () => {
    if (i >= values.length) throw new Error(`seqRandom exhausted at ${i}`);
    return values[i++];
  };
}

function host(session, type, payload = {}, actorId = 'host') {
  const snap = session.getSnapshot();
  return session.dispatch(
    createCommandEnvelope({
      commandId: `f1_${type}_${snap.stateVersion}_${Math.random().toString(36).slice(2, 8)}`,
      type,
      expectedStateVersion: snap.stateVersion,
      payload
    }),
    { actorId, allowSystem: actorId === 'host' || actorId === 'system' }
  );
}

function startNine(extra = {}) {
  const session = createGameSession({
    discipline: 'nineball',
    players: [
      { id: 'p1', seat: 1 },
      { id: 'p2', seat: 2 }
    ],
    recoveryPolicy: { allowHostRestart: true },
    ...extra
  });
  const r = host(session, COMMAND_TYPES.START_MATCH, {});
  assert.equal(r.ok, true);
  return session;
}

function rotationBalls() {
  return Array.from({ length: 9 }, (_, i) => ({
    id: i + 1,
    x: 300 + (i % 3) * 20,
    y: 120 + Math.floor(i / 3) * 20,
    visible: true,
    pocketed: false,
    vx: 0,
    vy: 0
  }));
}

describe('Phase 4F.1 contract & decision log', () => {
  it('uses session contract 4f.1', () => {
    assert.ok(['4f.1', '4f.2'].includes(SESSION_CONTRACT_VERSION));
  });

  it('documents approved BIH and shipping-local profiles', () => {
    const d = describeShippingVsSessionShotPolicy();
    assert.equal(d.sessionShippingLocal.profile, SHIPPING_LOCAL_PROFILE);
    assert.ok(d.approvedBehaviorDifferences.length >= 2);
    assert.equal(d.sessionTemporary.profile, TEMPORARY_POLICY_PROFILE);
  });
});

describe('Phase 4F.1 shipping-local vs legacy handleShoot reference', () => {
  it('matches human sweet-spot (no random) bit-for-bit', () => {
    const policy = createShippingLocalPolicy({ random: () => 0.5 });
    const intent = {
      angle: 0.42,
      power: 0.75,
      timingOffset: 0,
      english: 0,
      englishDirection: 90,
      strikeKind: STRIKE_KIND.HUMAN
    };
    const a = policy.resolveStrike(intent);
    const b = legacyHandleShootStrikeReference({
      aimAngle: 0.42,
      power: 0.75,
      timingOffset: 0,
      computerShooting: false,
      english: 0,
      englishDirection: 90
    }, () => 0.5);
    assert.equal(a.ok, true);
    assert.ok(Math.abs(a.strike.vx - b.vx) < EPS);
    assert.ok(Math.abs(a.strike.vy - b.vy) < EPS);
    assert.equal(a.strike.randomSamplesUsed, 0);
    assert.equal(b.samplesUsed, 0);
  });

  it('matches human in-green residual band without random', () => {
    const policy = createShippingLocalPolicy({ random: () => 0.5 });
    const timingOffset = 0.08;
    const a = policy.resolveStrike({
      angle: 1.1,
      power: 0.55,
      timingOffset,
      english: 0.2,
      englishDirection: 0,
      strikeKind: STRIKE_KIND.HUMAN
    });
    const b = legacyHandleShootStrikeReference({
      aimAngle: 1.1,
      power: 0.55,
      timingOffset,
      computerShooting: false,
      english: 0.2,
      englishDirection: 0
    }, () => 0.5);
    assert.equal(a.ok, true);
    assert.ok(Math.abs(a.strike.resolvedAngle - b.strikeAngle) < EPS);
    assert.ok(Math.abs(a.strike.resolvedPower - b.strikePower) < EPS);
    assert.equal(a.strike.randomSamplesUsed, 0);
  });

  it('matches human outside-sweet random sample order and values', () => {
    const policy = createShippingLocalPolicy({ random: seqRandom([0.11, 0.77]) });
    const timingOffset = 0.55;
    const a = policy.resolveStrike({
      angle: -0.3,
      power: 0.9,
      timingOffset,
      english: 0,
      englishDirection: 90,
      strikeKind: STRIKE_KIND.HUMAN
    });
    const b = legacyHandleShootStrikeReference({
      aimAngle: -0.3,
      power: 0.9,
      timingOffset,
      computerShooting: false
    }, seqRandom([0.11, 0.77]));
    assert.equal(a.ok, true);
    assert.equal(a.strike.randomSamplesUsed, 1);
    assert.equal(b.samplesUsed, 1);
    assert.ok(Math.abs(a.strike.vx - b.vx) < EPS);
    assert.ok(Math.abs(a.strike.vy - b.vy) < EPS);
  });

  it('computer stroke matches telegraphed plan angle (no second jitter)', () => {
    const plannedAngle = 0.91;
    const policy = createShippingLocalPolicy({ random: seqRandom([0.2, 0.8]) });
    const a = policy.resolveStrike({
      angle: plannedAngle,
      power: 0.85,
      timingOffset: 0,
      strikeKind: STRIKE_KIND.COMPUTER,
      english: 0.1,
      englishDirection: 180
    });
    const b = legacyHandleShootStrikeReference({
      aimAngle: plannedAngle,
      power: 0.85,
      computerShooting: true,
      english: 0.1,
      englishDirection: 180
    }, seqRandom([0.2, 0.8]));
    assert.equal(a.ok, true);
    assert.equal(a.strike.strikeKind, STRIKE_KIND.COMPUTER);
    assert.equal(a.strike.randomSamplesUsed, 0);
    assert.equal(b.samplesUsed, 0);
    assert.equal(a.strike.resolvedAngle, plannedAngle);
    assert.equal(b.strikeAngle, plannedAngle);
    assert.ok(Math.abs(a.strike.vx - b.vx) < EPS);
  });

  it('covers power extremes, english, and boundary timing offsets', () => {
    const cases = [
      { power: 0, english: 0, dir: 90, t: 0 },
      { power: 0.5, english: 0.5, dir: 0, t: 0.1 },
      { power: 1, english: 1, dir: 180, t: 0.1000001 },
      { power: 1, english: 0.7, dir: 270, t: 1 },
      { power: 0.3, english: 0, dir: 90, t: -0.55 }
    ];
    for (const c of cases) {
      const policy = createShippingLocalPolicy({ random: seqRandom([0.3, 0.6, 0.3, 0.6]) });
      const a = policy.resolveStrike({
        angle: 0.15,
        power: c.power,
        timingOffset: c.t,
        english: c.english,
        englishDirection: c.dir,
        strikeKind: STRIKE_KIND.HUMAN
      });
      assert.equal(a.ok, true, JSON.stringify(c));
      assert.ok(Number.isFinite(a.strike.vx));
      assert.ok(Number.isFinite(a.strike.spinFollow));
    }
    assert.ok(SHOT_ANGLE_JITTER > 0 && SHOT_POWER_JITTER > 0 && MAX_SHOT_SPEED > 0);
  });

  it('rejects client-supplied velocities and invalid intents', () => {
    const bad = validateShotIntent({
      angle: 0,
      power: 0.5,
      vx: 1,
      vy: 2
    });
    assert.equal(bad.ok, false);
    assert.ok(bad.errors.includes('resolved-strike-not-allowed-in-intent'));

    const nan = validateShotIntent({ angle: NaN, power: 0.5 });
    assert.equal(nan.ok, false);

    const over = resolveStrikeFromIntent(
      { angle: 0, power: 1.5, strikeKind: 'human' },
      { profile: SHIPPING_LOCAL_PROFILE, random: () => 0.5 }
    );
    assert.equal(over.ok, false);
  });

  it('retains local-deterministic for harnesses (no random)', () => {
    const a = resolveStrikeFromIntent(
      { angle: 0.2, power: 0.8, timingOffset: 0.5, strikeKind: 'human' },
      { profile: TEMPORARY_POLICY_PROFILE }
    );
    const b = resolveStrikeFromIntent(
      { angle: 0.2, power: 0.8, timingOffset: 0.5, strikeKind: 'human' },
      { profile: TEMPORARY_POLICY_PROFILE }
    );
    assert.equal(a.ok, true);
    assert.equal(a.strike.vx, b.strike.vx);
    assert.equal(a.strike.policyProfile, TEMPORARY_POLICY_PROFILE);
    assert.equal(a.strike.randomSamplesUsed, 0);
  });
});

describe('Phase 4F.1 session shipping-local + RNG injection', () => {
  it('session with shipping-local uses injected random sequence', () => {
    const session = startNine({
      policyProfile: SHIPPING_LOCAL_PROFILE,
      policyRandom: seqRandom([0.4, 0.6])
    });
    assert.equal(session.getSnapshot().boundaries.shotPolicy.shippingProfile, SHIPPING_LOCAL_PROFILE);
    assert.equal(host(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0,
      power: 0.7,
      timingOffset: 0.5,
      strikeKind: 'human',
      english: 0,
      englishDirection: 90
    }, 'p1').ok, true);
    assert.equal(host(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1').ok, true);
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
  });

  it('immutable snapshots after shipping-local begin', () => {
    const session = startNine({
      policyProfile: SHIPPING_LOCAL_PROFILE,
      policyRandom: () => 0.5
    });
    host(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0,
      power: 0.4,
      timingOffset: 0,
      strikeKind: 'human'
    }, 'p1');
    host(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1');
    const snap = session.getSnapshot();
    assert.throws(() => {
      snap.table.cueBall.x = 999;
    });
  });
});

describe('Phase 4F.1 BIH placement (approved strict)', () => {
  it('rejects overlapping commit; keeps prior legal pose and BIH rights', () => {
    const session = startNine();
    const harness = attachTestHarness(session);
    harness.injectPhysicalAndSettle({
      physical: {
        contactMade: true,
        firstBallHitId: 1,
        railAfterContact: true,
        objectCushionIds: [1],
        pocketed: [],
        table: { cueBall: { visible: true }, balls: rotationBalls() }
      },
      ctx: { isBreakShot: true }
    });
    const scratch = harness.injectPhysicalAndSettle({
      physical: {
        cueScratched: true,
        contactMade: true,
        firstBallHitId: 1,
        railAfterContact: true,
        objectCushionIds: [1],
        pocketed: [],
        table: { cueBall: { visible: false }, balls: rotationBalls() }
      },
      ctx: { isBreakShot: false, lowestIdAtStrokeStart: 1 }
    });
    assert.equal(scratch.ok, true, JSON.stringify(scratch.errors));
    assert.ok(scratch.outcomes.some((o) => o.type === 'foul' && o.code === FOUL_CODES.SCRATCH));
    const after = session.getSnapshot();
    assert.equal(after.table.cueBall.ballInHand, true);
    assert.equal(after.table.cueBall.placementCommitted, true);
    const legalX = after.table.cueBall.x;
    const legalY = after.table.cueBall.y;

    const overlapBall = after.table.balls.find((b) => b.visible && !b.pocketed);
    const bad = host(session, COMMAND_TYPES.PLACE_CUE, {
      x: overlapBall.x,
      y: overlapBall.y,
      region: after.table.cueBall.region || 'anywhere'
    }, 'p1');
    assert.equal(bad.ok, false);
    assert.ok(bad.errors.some((e) => e.startsWith('cue-overlaps-ball')));
    const still = session.getSnapshot();
    assert.equal(still.table.cueBall.ballInHand, true);
    assert.equal(still.table.cueBall.x, legalX);
    assert.equal(still.table.cueBall.y, legalY);
    assert.equal(still.table.cueBall.placementCommitted, true);
  });

  it('validateCuePlacement rejects kitchen and off-felt', () => {
    const session = startNine();
    const table = session.getSnapshot().table;
    const kitchenBad = validateCuePlacement({
      x: 400,
      y: 150,
      table,
      region: 'kitchen'
    });
    assert.equal(kitchenBad.ok, false);
    assert.ok(kitchenBad.errors.includes('kitchen-restriction-violated'));
    const off = validateCuePlacement({ x: 5, y: 5, table, region: 'anywhere' });
    assert.equal(off.ok, false);
    assert.ok(off.errors.includes('cue-off-felt'));
  });

  it('rejects BEGIN_SHOT when BIH without placementCommitted', () => {
    const session = startNine();
    const harness = attachTestHarness(session);
    harness.patchCueBallForTest({
      ballInHand: true,
      region: 'anywhere',
      placementCommitted: false,
      x: 200,
      y: 150
    });
    host(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0,
      power: 0.5,
      timingOffset: 0,
      strikeKind: 'human'
    }, 'p1');
    const began = host(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1');
    assert.equal(began.ok, false);
    assert.ok(began.errors.includes('cue-placement-not-committed'));
    assert.equal(session.getSnapshot().table.cueBall.ballInHand, true);
  });

  it('legal PLACE_CUE retains BIH until BEGIN_SHOT clears it', () => {
    const session = startNine();
    const harness = attachTestHarness(session);
    harness.patchCueBallForTest({
      ballInHand: true,
      region: 'anywhere',
      placementCommitted: false,
      x: 200,
      y: 150
    });
    const placed = host(session, COMMAND_TYPES.PLACE_CUE, {
      x: 220,
      y: 160,
      region: 'anywhere'
    }, 'p1');
    assert.equal(placed.ok, true);
    assert.equal(session.getSnapshot().table.cueBall.ballInHand, true);
    assert.equal(session.getSnapshot().table.cueBall.placementCommitted, true);
    host(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0,
      power: 0.4,
      timingOffset: 0,
      strikeKind: 'human'
    }, 'p1');
    assert.equal(host(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1').ok, true);
    assert.equal(Boolean(session.getSnapshot().table.cueBall.ballInHand), false);
  });
});

describe('Phase 4F.1 fault recovery (D2)', () => {
  it('simulation fault ACK restores pre-shot, keeps diagnostics, denies restart by default', () => {
    const session = createGameSession({
      discipline: 'nineball',
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }],
      recoveryPolicy: { allowHostRestart: false }
    });
    host(session, COMMAND_TYPES.START_MATCH, {});
    const phaseBefore = session.getSnapshot().rules.phase;
    host(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0,
      power: 0.9,
      timingOffset: 0,
      strikeKind: 'human'
    }, 'p1');
    host(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1');
    const limited = session.runPhysicsUntilRest({ maxFrames: 1 });
    assert.equal(limited.ok, false);
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.SIMULATION_FAULT);
    const faultDiag = session.getSnapshot().lastSimulationFault;
    assert.ok(faultDiag);
    const ack = host(session, COMMAND_TYPES.ACK_SIMULATION_FAULT, {}, 'host');
    assert.equal(ack.ok, true);
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
    assert.equal(session.getSnapshot().rules.phase, phaseBefore);
    assert.ok(session.getSnapshot().lastSimulationFault);
    const restart = host(session, COMMAND_TYPES.AUTHORIZE_LOCAL_RESTART, {}, 'host');
    assert.equal(restart.ok, false);
    assert.equal(restart.reason, REJECT_REASONS.RESTART_NOT_AUTHORIZED);
  });

  it('local play session may restart; ackGrantsRestart stays false', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    host(session, COMMAND_TYPES.START_MATCH, {});
    const snap = session.getSnapshot();
    assert.equal(snap.recoveryPolicy.allowHostRestart, true);
    assert.equal(snap.recoveryPolicy.ackGrantsRestart, false);
    assert.equal(host(session, COMMAND_TYPES.AUTHORIZE_LOCAL_RESTART, { reason: 'test' }, 'host').ok, true);
  });
});

describe('Phase 4F.1 isolation', () => {
  it('independent sessions do not share RNG, table identity, or strike outcomes', () => {
    const s1 = startNine({
      policyProfile: SHIPPING_LOCAL_PROFILE,
      policyRandom: seqRandom([0.1, 0.2])
    });
    const s2 = startNine({
      policyProfile: SHIPPING_LOCAL_PROFILE,
      policyRandom: seqRandom([0.9, 0.8])
    });
    assert.notEqual(s1.getSnapshot().sessionId, s2.getSnapshot().sessionId);
    const intent = {
      angle: 0, power: 0.6, timingOffset: 0.5, strikeKind: 'human',
      english: 0, englishDirection: 90
    };
    const r1 = resolveStrikeFromIntent(intent, {
      profile: SHIPPING_LOCAL_PROFILE,
      random: seqRandom([0.1, 0.2])
    });
    const r2 = resolveStrikeFromIntent(intent, {
      profile: SHIPPING_LOCAL_PROFILE,
      random: seqRandom([0.9, 0.8])
    });
    assert.equal(r1.ok && r2.ok, true);
    assert.notEqual(r1.strike.vx, r2.strike.vx);
    host(s1, COMMAND_TYPES.SUBMIT_SHOT_INTENT, intent, 'p1');
    host(s2, COMMAND_TYPES.SUBMIT_SHOT_INTENT, intent, 'p1');
    assert.equal(host(s1, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1').ok, true);
    assert.equal(host(s2, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1').ok, true);
    assert.equal(s1.getSnapshot().lifecycle, SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
    assert.equal(s2.getSnapshot().lifecycle, SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
    assert.throws(() => {
      s1.getSnapshot().table.cueBall.x = 1;
    });
  });
});
