/**
 * Play Pool — Correctness and Multiplayer Hardening, second pass.
 * M3: clients retain recovery classifications and ignore stale settlement messages.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRemoteOnlineRuntime } from '../../online/createRemoteOnlineRuntime.js';

const previousRaf = globalThis.requestAnimationFrame;
const previousCancel = globalThis.cancelAnimationFrame;
let frames = [];

beforeEach(() => {
  frames = [];
  globalThis.requestAnimationFrame = (fn) => {
    frames.push(fn);
    return frames.length;
  };
  globalThis.cancelAnimationFrame = () => {};
});

afterEach(() => {
  globalThis.requestAnimationFrame = previousRaf;
  globalThis.cancelAnimationFrame = previousCancel;
});

function setup(seat) {
  let listener = null;
  const tips = [];
  const client = {
    subscribe(fn) {
      listener = fn;
      return () => { listener = null; };
    },
    send() {}
  };
  const runtime = createRemoteOnlineRuntime({
    client,
    seat,
    initialSnapshot: { lifecycle: 'rack_active', stateVersion: 1, shooter: 1, rules: { shooter: 1 } },
    initialTable: {
      cueBall: { x: 100, y: 150, visible: true },
      balls: [{ id: 1, x: 400, y: 150, visible: true, pocketed: false }]
    },
    setGameState() {},
    getPresentationHost: () => ({
      offerTableTip: (kind, text) => tips.push({ kind, text })
    })
  });
  return { runtime, tips, send: (msg) => listener(msg) };
}

const table = (x) => ({
  cueBall: { x, y: 150, visible: true },
  balls: [{ id: 1, x: 400, y: 150, visible: true, pocketed: false }]
});

describe('M3 client recovery presentation', () => {
  it('keeps the recovery error, failure kind and lifecycle from the server', () => {
    const { runtime, tips, send } = setup(1);
    send({
      type: 'shot.settled',
      shotId: 'shot-a',
      snapshot: { lifecycle: 'rack_active', stateVersion: 5, shooter: 1 },
      table: table(100),
      physicsOk: false,
      physicsError: 'unexpected simulation exception',
      recovered: true,
      recoveryError: null,
      failureKind: 'simulation-exception',
      lifecycle: 'rack_active'
    });
    const failure = runtime.getLastPhysicsFailure();
    assert.equal(failure.failureKind, 'simulation-exception');
    assert.equal(failure.recovered, true);
    assert.equal(failure.lifecycle, 'rack_active');
    assert.ok(tips.some((tip) => tip.text.includes('restored')));
  });

  it('applies the same recovered table on both seats', () => {
    const one = setup(1);
    const two = setup(2);
    const message = {
      type: 'shot.settled',
      shotId: 'shot-b',
      snapshot: { lifecycle: 'rack_active', stateVersion: 7, shooter: 2 },
      table: table(222),
      physicsOk: false,
      physicsError: 'settlement-fault',
      recovered: true,
      failureKind: 'settlement-fault',
      lifecycle: 'rack_active'
    };
    for (const client of [one, two]) {
      client.send({ type: 'shot.began', shotId: 'shot-b', strike: { vx: 2, vy: 0, shotId: 'shot-b' }, tableBefore: table(100) });
      client.send(message);
      let n = 0;
      while (frames.length && n < 5000) {
        const fn = frames.shift();
        fn(n * 16.67);
        n += 1;
      }
    }
    assert.equal(one.runtime.getSnapshot().stateVersion, two.runtime.getSnapshot().stateVersion);
    assert.equal(one.runtime.getLastPhysicsFailure().failureKind, 'settlement-fault');
    assert.equal(two.runtime.getLastPhysicsFailure().failureKind, 'settlement-fault');
  });

  it('ignores a late settlement from an older state version', () => {
    const { runtime, send } = setup(1);
    send({
      type: 'shot.settled',
      shotId: 'newer',
      snapshot: { lifecycle: 'rack_active', stateVersion: 10, shooter: 1 },
      table: table(300),
      physicsOk: true
    });
    send({
      type: 'shot.began',
      shotId: 'newer',
      strike: { vx: 1, vy: 0, shotId: 'newer' },
      tableBefore: table(100)
    });
    let n = 0;
    while (frames.length && n < 5000) {
      frames.shift()(n * 16.67);
      n += 1;
    }
    const version = runtime.getSnapshot().stateVersion;
    send({
      type: 'shot.settled',
      shotId: 'older',
      snapshot: { lifecycle: 'rack_active', stateVersion: 4, shooter: 2 },
      table: table(50),
      physicsOk: true
    });
    assert.equal(runtime.getSnapshot().stateVersion, version);
  });

  it('explains a match that ended because recovery was not possible', () => {
    const { tips, send, runtime } = setup(1);
    send({
      type: 'shot.settled',
      shotId: 'failed',
      snapshot: null,
      table: null,
      physicsOk: false,
      physicsError: 'physics-failed',
      recovered: false,
      recoveryError: 'recovery-rejected',
      failureKind: 'simulation-fault',
      terminated: true
    });
    send({ type: 'match.terminated', reason: 'simulation-fault', winnerSeat: null });
    assert.equal(runtime.getLastPhysicsFailure().terminated, true);
    assert.equal(runtime.getLastPhysicsFailure().recoveryError, 'recovery-rejected');
    assert.ok(tips.some((tip) => tip.text.includes('No winner was recorded')));
  });
});
