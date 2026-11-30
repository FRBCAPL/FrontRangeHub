/**
 * Phase 4F.2 → 4F.3 pre-cutover verification gate (Node-verifiable items).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGameSession,
  createCommandEnvelope,
  COMMAND_TYPES,
  SESSION_LIFECYCLE,
  createPresentationBridge,
  createAnimationScheduler,
  SHIPPING_LOCAL_PROFILE
} from '../../session/index.js';

function host(session, type, payload = {}, actorId = 'p1') {
  const snap = session.getSnapshot();
  return session.dispatch(
    createCommandEnvelope({
      commandId: `gate_${type}_${snap.stateVersion}_${Math.random().toString(36).slice(2, 8)}`,
      type,
      expectedStateVersion: snap.stateVersion,
      payload
    }),
    { actorId, allowSystem: actorId === 'host' }
  );
}

function boot() {
  const session = createGameSession({
    discipline: 'nineball',
    players: [
      { id: 'p1', seat: 1, controller: 'human' },
      { id: 'p2', seat: 2, controller: 'computer' }
    ],
    recoveryPolicy: { allowHostRestart: true },
    policyProfile: 'local-deterministic'
  });
  assert.equal(host(session, COMMAND_TYPES.START_MATCH, {}, 'host').ok, true);
  return session;
}

describe('Phase 4F.2→4F.3 gate — strikeKind trust', () => {
  it('cannot select computer strike policy via forged payload', () => {
    const session = createGameSession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'human' }
      ],
      policyProfile: SHIPPING_LOCAL_PROFILE,
      policyRandom: () => 0.5,
      recoveryPolicy: { allowHostRestart: true }
    });
    host(session, COMMAND_TYPES.START_MATCH, {}, 'host');
    host(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0.2,
      power: 0.6,
      timingOffset: 0,
      strikeKind: 'computer'
    }, 'p1');
    assert.equal(session.getSnapshot().pendingShotIntent.strikeKind, 'human');
  });
});

describe('Phase 4F.2→4F.3 gate — animation ownership', () => {
  it('stateVersion does not change during incremental physics frames', () => {
    const session = boot();
    host(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0, power: 0.55, timingOffset: 0
    }, 'p1');
    host(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1');
    const v0 = session.getSnapshot().stateVersion;
    const life0 = session.getSnapshot().lifecycle;
    assert.equal(life0, SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
    for (let i = 0; i < 5; i += 1) {
      const r = session.stepPhysicsFrame();
      if (!r.ok || r.allStopped) break;
      assert.equal(
        session.getSnapshot().stateVersion,
        v0,
        'physics frames must not bump stateVersion'
      );
    }
  });

  it('second bridge cannot claim animation ownership of the same session', () => {
    const session = boot();
    const gameplayCounts = { a: 0, b: 0 };
    const bridgeA = createPresentationBridge({
      session,
      onGameplay: () => {
        gameplayCounts.a += 1;
      },
      rafOpts: { raf: undefined, caf: undefined }
    });
    const bridgeB = createPresentationBridge({
      session,
      onGameplay: () => {
        gameplayCounts.b += 1;
      },
      rafOpts: { raf: undefined, caf: undefined }
    });

    host(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0, power: 0.5, timingOffset: 0
    }, 'p1');
    const beforeA = gameplayCounts.a;
    host(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1');
    // One scheduler should own; the other start fails at claim
    assert.equal(bridgeA.isAnimating() || bridgeB.isAnimating(), true);
    // Direct step without matching owner fails once owner claimed
    const owned = session.getAnimationOwnerId();
    assert.ok(owned);
    const rogue = session.stepPhysicsFrame({ ownerId: 'intruder' });
    assert.equal(rogue.ok, false);
    assert.equal(rogue.reason, 'animation-owner-mismatch');

    // PHYSICS_STEPPED must not thrash both gameplay counters every frame
    const afterBeginGameplay = gameplayCounts.a + gameplayCounts.b;
    // Drive a few owned frames
    for (let i = 0; i < 3; i += 1) {
      session.stepPhysicsFrame({ ownerId: owned });
    }
    assert.equal(
      gameplayCounts.a + gameplayCounts.b,
      afterBeginGameplay,
      'physics frames must not force gameplay UI publishes'
    );
    assert.ok(gameplayCounts.a >= beforeA);

    bridgeA.dispose();
    bridgeB.dispose();
    assert.equal(session.getAnimationOwnerId(), null);
  });

  it('two schedulers cannot both run on one session', () => {
    const session = boot();
    host(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0, power: 0.4, timingOffset: 0
    }, 'p1');
    host(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1');
    const s1 = createAnimationScheduler({
      session,
      ownerId: 'owner-a',
      raf: (fn) => setTimeout(fn, 0),
      caf: clearTimeout
    });
    const s2 = createAnimationScheduler({
      session,
      ownerId: 'owner-b',
      raf: (fn) => setTimeout(fn, 0),
      caf: clearTimeout
    });
    assert.equal(s1.start().ok, true);
    assert.equal(s2.start().ok, false);
    s1.dispose();
    assert.equal(session.getAnimationOwnerId(), null);
    s2.dispose();
  });
});
