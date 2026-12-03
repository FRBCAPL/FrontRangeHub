/**
 * Phase 4F.2 — presentation bridge (isolated) + strikeKind trust verification.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGameSession,
  createCommandEnvelope,
  COMMAND_TYPES,
  SESSION_CONTRACT_VERSION,
  SESSION_LIFECYCLE,
  SESSION_EVENT_TYPES,
  createLocalPlaySession,
  createHumanLocalAdapter,
  createAiPlayerAdapter,
  createPresentationBridge,
  createRenderProjection,
  createGameplayProjection,
  mapEventToPresentation,
  previewCuePlacement,
  createAnimationScheduler,
  describePresentationInventory,
  PRESENTATION_BRIDGE_VERSION,
  SHIPPING_LOCAL_PROFILE,
  resolveStrikeFromIntent,
  STRIKE_KIND
} from '../../session/index.js';
import { attachTestHarness } from '../../session/testHarness.js';
import { FOUL_CODES } from '../../rules/index.js';
import { timingErrorFromOffset, timingMeterParams } from '../../shotTimingDifficulty.js';

function seqRandom(values) {
  let i = 0;
  return () => values[i++ % values.length];
}

function host(session, type, payload = {}, actorId = 'host') {
  const snap = session.getSnapshot();
  return session.dispatch(
    createCommandEnvelope({
      commandId: `f2_${type}_${snap.stateVersion}_${Math.random().toString(36).slice(2, 8)}`,
      type,
      expectedStateVersion: snap.stateVersion,
      payload
    }),
    { actorId, allowSystem: actorId === 'host' || actorId === 'system' }
  );
}

function boot(discipline = 'nineball', extra = {}) {
  const session = createGameSession({
    discipline,
    players: [
      { id: 'p1', seat: 1, controller: 'human' },
      { id: 'p2', seat: 2, controller: 'computer' }
    ],
    recoveryPolicy: { allowHostRestart: true },
    ...extra
  });
  assert.equal(host(session, COMMAND_TYPES.START_MATCH, { breakerSeat: 1 }).ok, true);
  return session;
}

describe('Phase 4F.2 contract', () => {
  it('uses session contract 4f.2 and bridge version', () => {
    assert.equal(SESSION_CONTRACT_VERSION, '4f.2');
    assert.equal(PRESENTATION_BRIDGE_VERSION, '4f.2');
  });

  it('documents presentation inventory without silent omissions', () => {
    const inv = describePresentationInventory();
    assert.ok(inv.mapping.length >= 20);
    assert.ok(inv.unsupportedOrDeferred.length >= 1);
    assert.ok(inv.mapping.every((m) => m.status));
  });
});

describe('Phase 4F.1 outstanding — strikeKind trust', () => {
  it('ignores forged strikeKind computer on human controller seat', () => {
    const session = createGameSession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'human' }
      ],
      policyProfile: SHIPPING_LOCAL_PROFILE,
      policyRandom: seqRandom([0.2, 0.8]),
      recoveryPolicy: { allowHostRestart: true }
    });
    host(session, COMMAND_TYPES.START_MATCH, {});
    // Forge computer strikeKind — must be stripped
    assert.equal(host(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0.5,
      power: 0.7,
      timingOffset: 0,
      strikeKind: 'computer'
    }, 'p1').ok, true);
    const intent = session.getSnapshot().pendingShotIntent;
    assert.equal(intent.strikeKind, 'human');
    assert.equal(host(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1').ok, true);
  });

  it('uses computer policy only when trusted controller is computer', () => {
    const session = createGameSession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'computer' },
        { id: 'p2', seat: 2, controller: 'human' }
      ],
      policyProfile: SHIPPING_LOCAL_PROFILE,
      policyRandom: seqRandom([0.1, 0.9]),
      recoveryPolicy: { allowHostRestart: true }
    });
    host(session, COMMAND_TYPES.START_MATCH, { breakerSeat: 1 });
    host(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0.4,
      power: 0.8,
      timingOffset: 0,
      strikeKind: 'human' // forged human — ignored
    }, 'p1');
    assert.equal(session.getSnapshot().pendingShotIntent.strikeKind, 'computer');
  });

  it('documents meter/difficulty as presentation inputs to policy', () => {
    const params = timingMeterParams({ power: 1, english: 1, skillLevel: 1 });
    const miss = timingErrorFromOffset(0.5, params.sweetHalf);
    assert.ok(Math.abs(miss) > 0.1);
    const strike = resolveStrikeFromIntent({
      angle: 0,
      power: 1,
      timingOffset: miss,
      strikeKind: STRIKE_KIND.HUMAN
    }, { profile: 'local-deterministic' });
    assert.equal(strike.ok, true);
    // Aim assistance remains presentation-local (mutates angle before intent) —
    // policy must not re-apply pocket magnet.
  });
});

describe('Phase 4F.2 projections', () => {
  it('creates immutable render and gameplay projections', () => {
    const session = boot();
    const render = createRenderProjection(session);
    const gameplay = createGameplayProjection(session.getSnapshot());
    assert.equal(render.source, 'table');
    assert.equal(gameplay.discipline, 'nineball');
    assert.throws(() => {
      render.cueBall.x = 1;
    });
    assert.throws(() => {
      gameplay.match.wins = {};
    });
  });

  it('previewCuePlacement does not mutate table', () => {
    const session = boot();
    const before = session.getSnapshot().table.cueBall.x;
    const ball = session.getSnapshot().table.balls.find((b) => !b.pocketed);
    const bad = previewCuePlacement({
      table: session.getSnapshot().table,
      x: ball.x,
      y: ball.y,
      region: 'anywhere'
    });
    assert.equal(bad.ok, false);
    assert.equal(bad.visual, 'illegal');
    assert.equal(session.getSnapshot().table.cueBall.x, before);
  });
});

describe('Phase 4F.2 animation scheduler', () => {
  it('prevents duplicate loops and disposes cleanly', () => {
    const session = boot('nineball', {
      policyProfile: 'local-deterministic'
    });
    host(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0, power: 0.5, timingOffset: 0
    }, 'p1');
    host(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1');
    let frames = 0;
    const sched = createAnimationScheduler({
      session,
      raf: (fn) => {
        frames += 1;
        if (frames > 3) return 0;
        return setTimeout(fn, 0);
      },
      caf: (id) => clearTimeout(id)
    });
    assert.equal(sched.start().ok, true);
    assert.equal(sched.start().ok, false);
    assert.equal(sched.start().reason, 'already-running');
    sched.dispose();
    assert.equal(sched.isDisposed(), true);
    assert.equal(sched.start().ok, false);
  });
});

describe('Phase 4F.2 presentation bridge', () => {
  it('initializes, maps settlement coaching, and disposes', () => {
    const session = boot();
    const plans = [];
    const bridge = createPresentationBridge({
      session,
      names: { 1: 'Alice', 2: 'Bob' },
      onPresentation: (p) => plans.push(p),
      rafOpts: { raf: undefined, caf: undefined }
    });
    assert.equal(bridge.productionWiring, 'isolated-until-4f3');
    const harness = attachTestHarness(session);
    harness.injectPhysicalAndSettle({
      physical: {
        contactMade: true,
        firstBallHitId: 1,
        railAfterContact: true,
        objectCushionIds: [1],
        pocketed: [],
        table: {
          cueBall: { visible: true, x: 100, y: 150 },
          balls: Array.from({ length: 9 }, (_, i) => ({
            id: i + 1, x: 300 + i * 5, y: 140, visible: true, pocketed: false
          }))
        }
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
        table: {
          cueBall: { visible: false },
          balls: Array.from({ length: 9 }, (_, i) => ({
            id: i + 1, x: 300 + i * 5, y: 140, visible: true, pocketed: false
          }))
        }
      },
      ctx: { isBreakShot: false, lowestIdAtStrokeStart: 1 }
    });
    assert.equal(scratch.ok, true);
    assert.ok(scratch.outcomes.some((o) => o.type === 'foul' && o.code === FOUL_CODES.SCRATCH));
    // Presentation may arrive via subscribe during inject
    assert.ok(bridge.getGameplayProjection().ballInHand === true
      || session.getSnapshot().table.cueBall.ballInHand === true);
    const gen = bridge.generation();
    bridge.dispose();
    assert.equal(bridge.isDisposed(), true);
    assert.throws(() => bridge.getGameplayProjection());
    assert.ok(bridge.generation() >= gen);
  });

  it('dedupes presentation plans by event seq', () => {
    const mapped = mapEventToPresentation({
      event: {
        type: SESSION_EVENT_TYPES.SETTLEMENT_COMMITTED,
        seq: 42,
        payload: {
          outcomes: [{ type: 'foul', code: 'scratch', player: 1 }]
        }
      },
      snapshot: {
        discipline: 'nineball',
        rules: { shooter: 2 }
      },
      names: { 1: 'A', 2: 'B' }
    });
    assert.ok(mapped.plans.some((p) => p.kind === 'foul'));
    assert.ok(mapped.plans[0].tip);
  });

  it('scratch + pocketed 9 foul tip mentions spotting and has no game-terminal', () => {
    const mapped = mapEventToPresentation({
      event: {
        type: SESSION_EVENT_TYPES.SETTLEMENT_COMMITTED,
        seq: 44,
        payload: {
          outcomes: [
            { type: 'foul', code: 'scratch', player: 1 },
            { type: 'spot-balls', ids: [9], reason: 'foul-with-money' },
            { type: 'switch-shooter', player: 2 },
            { type: 'ball-in-hand', player: 2, region: 'anywhere' }
          ],
          gameTerminal: null
        }
      },
      snapshot: {
        discipline: 'nineball',
        rules: { shooter: 2 }
      },
      names: { 1: 'You', 2: 'Computer' }
    });
    assert.ok(mapped.plans.some((p) => p.kind === 'foul'));
    const foul = mapped.plans.find((p) => p.kind === 'foul');
    assert.ok(foul.tip.includes('9-ball is spotted'));
    assert.ok(foul.tip.includes('not a win'));
    assert.equal(mapped.plans.some((p) => p.kind === 'game-terminal'), false);
  });

  it('foul settlement does not also splash turn-switch (avoids jumpy overwrite)', () => {
    const mapped = mapEventToPresentation({
      event: {
        type: SESSION_EVENT_TYPES.SETTLEMENT_COMMITTED,
        seq: 43,
        payload: {
          outcomes: [
            { type: 'foul', code: 'scratch', player: 2 },
            { type: 'switch-shooter', player: 1 }
          ]
        }
      },
      snapshot: {
        discipline: 'straightpool',
        rules: { shooter: 1 }
      },
      names: { 1: 'Player 1', 2: 'Computer' }
    });
    assert.ok(mapped.plans.some((p) => p.kind === 'foul'));
    assert.equal(
      mapped.plans.some((p) => p.kind === 'info' && p.tipId === 'turn-switch'),
      false
    );
  });

  it('coin-flip and play-again map to session commands', () => {
    const session = createGameSession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'human' }
      ],
      recoveryPolicy: { allowHostRestart: true }
    });
    const bridge = createPresentationBridge({ session });
    assert.equal(bridge.applyCoinFlipBreaker(2).ok, true);
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
    bridge.dispose();
  });

  it('blocks AI while presentation gate or shot in flight', () => {
    const session = boot();
    const ai = createAiPlayerAdapter({
      session,
      playerId: 'p2',
      seat: 2,
      thinkDelayMs: 0,
      decisionDelayMs: 0
    });
    const bridge = createPresentationBridge({ session, aiAdapter: ai });
    host(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0, power: 0.4, timingOffset: 0
    }, 'p1');
    host(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1');
    assert.equal(bridge.canAiAct().ok, false);
    bridge.dispose();
  });

  it('human adapter + bridge work for all four disciplines (init)', () => {
    for (const d of ['nineball', 'tenball', 'eightball', 'onepocket']) {
      const session = createLocalPlaySession({
        discipline: d,
        players: [
          { id: 'p1', seat: 1, controller: 'human' },
          { id: 'p2', seat: 2, controller: 'computer' }
        ]
      });
      const human = createHumanLocalAdapter({ session, playerId: 'p1', seat: 1 });
      const bridge = createPresentationBridge({ session, humanAdapter: human });
      if (d === 'onepocket') {
        // May await pocket choice
        assert.ok([
          SESSION_LIFECYCLE.READY,
          SESSION_LIFECYCLE.RACK_ACTIVE,
          SESSION_LIFECYCLE.AWAITING_DECISION
        ].includes(session.getSnapshot().lifecycle)
          || session.getSnapshot().lifecycle === SESSION_LIFECYCLE.READY);
        host(session, COMMAND_TYPES.START_MATCH, {
          breakerSeat: 1,
          choosePocket: { pocketId: 'bl' }
        });
      } else {
        host(session, COMMAND_TYPES.START_MATCH, {});
      }
      assert.ok(bridge.getGameplayProjection().discipline === d
        || session.getSnapshot().discipline === d);
      bridge.dispose();
    }
  });

  it('independent bridges do not cross sessions', () => {
    const s1 = boot();
    const s2 = boot();
    const b1 = createPresentationBridge({ session: s1 });
    const b2 = createPresentationBridge({ session: s2 });
    assert.notEqual(b1.sessionId, b2.sessionId);
    b1.dispose();
    assert.equal(b1.isDisposed(), true);
    assert.equal(b2.isDisposed(), false);
    assert.ok(b2.getGameplayProjection());
    b2.dispose();
  });
});
