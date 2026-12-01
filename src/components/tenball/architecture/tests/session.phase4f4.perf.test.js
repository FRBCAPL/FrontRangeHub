/**
 * Phase 4F.4 — integration performance regressions (Node measurements).
 * Complements browser fixtures; does not replace controlled browser captures.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createLocalPlaySession } from '../../session/adapters/index.js';
import { createPresentationBridge } from '../../session/bridge/index.js';
import { createAnimationScheduler } from '../../session/bridge/animationScheduler.js';
import { COMMAND_TYPES, createCommandEnvelope, SESSION_LIFECYCLE } from '../../session/contracts.js';

function dispatch(session, type, payload = {}, actorId = 'host') {
  const snap = session.getSnapshot();
  return session.dispatch(
    createCommandEnvelope({
      commandId: `perf_${type}_${snap.stateVersion}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      expectedStateVersion: snap.stateVersion,
      payload
    }),
    { actorId, allowSystem: actorId === 'host', adapter: 'test' }
  );
}

function beginInFlight(session) {
  assert.equal(dispatch(session, COMMAND_TYPES.START_MATCH, { breakerSeat: 1 }, 'host').ok, true);
  assert.equal(
    dispatch(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0,
      power: 0.85,
      timingOffset: 0
    }, 'p1').ok,
    true
  );
  assert.equal(dispatch(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1').ok, true);
  assert.equal(session.getLifecycle(), SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
}

describe('Phase 4F.4 — physics-frame snapshot hot path', () => {
  it('getLifecycle avoids full snapshot clone', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'computer' }
      ]
    });
    assert.equal(dispatch(session, COMMAND_TYPES.START_MATCH, { breakerSeat: 1 }, 'host').ok, true);
    assert.equal(session.getLifecycle(), SESSION_LIFECYCLE.RACK_ACTIVE);
    assert.equal(session.getLifecycle(), session.getSnapshot().lifecycle);
  });

  it('stepPhysicsFrame does not include snapshot by default', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'computer' }
      ]
    });
    beginInFlight(session);
    const r = session.stepPhysicsFrame();
    assert.equal(r.ok, true);
    assert.equal(Object.prototype.hasOwnProperty.call(r, 'snapshot'), false);
    if (!r.allStopped) {
      assert.equal(r.lifecycle, SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
    }
  });

  it('animationScheduler does not call getSnapshot per frame while in flight', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'computer' }
      ]
    });
    beginInFlight(session);

    let snapshotCalls = 0;
    const wrapped = {
      ...session,
      getSnapshot: (...args) => {
        snapshotCalls += 1;
        return session.getSnapshot(...args);
      },
      getLifecycle: () => session.getLifecycle(),
      stepPhysicsFrame: (opts) => session.stepPhysicsFrame(opts),
      claimAnimationOwner: (id) => session.claimAnimationOwner(id),
      releaseAnimationOwner: (id) => session.releaseAnimationOwner(id)
    };

    const queue = [];
    const scheduler = createAnimationScheduler({
      session: wrapped,
      ownerId: 'perf-sched',
      raf: (fn) => {
        queue.push(fn);
        return queue.length;
      },
      caf: () => {},
      onFrame: () => {}
    });

    const started = scheduler.start();
    assert.equal(started.ok, true);
    const baseline = snapshotCalls;
    for (let i = 0; i < 8 && queue.length; i += 1) {
      const fn = queue.shift();
      fn();
    }
    assert.equal(
      snapshotCalls,
      baseline,
      'in-flight ticks must use getLifecycle, not getSnapshot'
    );
    scheduler.dispose();
  });

  it('full getSnapshot is measurably heavier than getLifecycle', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'computer' }
      ]
    });
    beginInFlight(session);

    const rounds = 40;
    const tLife0 = performance.now();
    for (let i = 0; i < rounds; i += 1) session.getLifecycle();
    const lifeMs = performance.now() - tLife0;

    const tSnap0 = performance.now();
    for (let i = 0; i < rounds; i += 1) session.getSnapshot();
    const snapMs = performance.now() - tSnap0;

    assert.ok(
      snapMs > lifeMs * 3,
      `expected snapshot (${snapMs.toFixed(2)}ms) >> lifecycle (${lifeMs.toFixed(2)}ms)`
    );
  });

  it('presentation bridge does not publish gameplay on physics frames', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'computer' }
      ]
    });
    let gameplay = 0;
    const bridge = createPresentationBridge({
      session,
      onGameplay: () => {
        gameplay += 1;
      },
      onRender: () => {},
      rafOpts: {
        raf: (fn) => setTimeout(fn, 0),
        caf: (id) => clearTimeout(id)
      }
    });
    assert.equal(dispatch(session, COMMAND_TYPES.START_MATCH, { breakerSeat: 1 }, 'host').ok, true);
    assert.equal(
      dispatch(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
        angle: 0, power: 0.5, timingOffset: 0
      }, 'p1').ok,
      true
    );
    assert.equal(dispatch(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1').ok, true);
    assert.ok(bridge.isAnimating());
    const afterBegin = gameplay;
    const owned = session.getAnimationOwnerId();
    for (let i = 0; i < 5; i += 1) {
      session.stepPhysicsFrame({ ownerId: owned });
    }
    assert.equal(gameplay, afterBegin, 'physics frames must not force gameplay UI publishes');
    bridge.dispose();
  });
});
