/**
 * Online clients animate a local flight, then finish on the server table.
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
    getPresentationHost: () => ({})
  });
  return { runtime, send: (msg) => listener(msg) };
}

function runFlight() {
  let n = 0;
  while (frames.length && n < 5000) {
    frames.shift()(n * 16.67);
    n += 1;
  }
}

describe('online clients finish on the server table', () => {
  it('replaces the local flight end with the server final positions', () => {
    const { runtime, send } = setup(1);
    const before = {
      cueBall: { x: 100, y: 150, visible: true },
      balls: [{ id: 1, x: 400, y: 150, visible: true, pocketed: false }]
    };
    const serverTable = {
      cueBall: { x: 180, y: 150, visible: true },
      balls: [{ id: 1, x: 455.25, y: 162.5, visible: true, pocketed: false }]
    };
    send({
      type: 'shot.began',
      shotId: 'shot-server',
      strike: { vx: 8, vy: 0, shotId: 'shot-server' },
      tableBefore: before
    });
    runFlight();
    assert.notEqual(runtime.getSnapshot().table.cueBall.x, serverTable.cueBall.x);
    send({
      type: 'shot.settled',
      shotId: 'shot-server',
      snapshot: { lifecycle: 'rack_active', stateVersion: 4, shooter: 2 },
      table: serverTable,
      physicsOk: true
    });
    const snap = runtime.getSnapshot();
    assert.equal(snap.table.cueBall.x, serverTable.cueBall.x);
    assert.equal(snap.table.cueBall.y, serverTable.cueBall.y);
    assert.equal(snap.table.balls[0].x, serverTable.balls[0].x);
    assert.equal(snap.table.balls[0].y, serverTable.balls[0].y);
  });
});
