/**
 * Play Pool — Correctness and Multiplayer Hardening.
 * M3: local reproduction of an online flight reports physics failures.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { playOnlineFlight } from '../../online/onlineTableModel.js';

let frames = [];
const previousRaf = globalThis.requestAnimationFrame;
const previousCancel = globalThis.cancelAnimationFrame;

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

function runFrames(limit = 5000) {
  let t = 0;
  let n = 0;
  while (frames.length && n < limit) {
    const fn = frames.shift();
    t += 16.67;
    fn(t);
    n += 1;
  }
}

const table = {
  cueBall: { x: 150, y: 140, visible: true, pocketed: false },
  balls: [
    { id: 1, x: 400, y: 140, visible: true, pocketed: false },
    { id: 9, x: 450, y: 140, visible: true, pocketed: false }
  ]
};

describe('M3 online flight failure reporting', () => {
  it('reports success when the reproduced flight reaches rest', () => {
    let result = null;
    playOnlineFlight({
      tableBefore: table,
      strike: { vx: 3, vy: 0, shotId: 'ok' },
      onDone: (r) => { result = r; }
    });
    runFrames();
    assert.equal(result?.ok, true, JSON.stringify(result));
  });

  it('reports failure when the flight cannot start', () => {
    let result = null;
    playOnlineFlight({
      tableBefore: null,
      strike: { vx: 3, vy: 0 },
      onDone: (r) => { result = r; }
    });
    assert.equal(result?.ok, false);
  });

  it('reports failure when the strike cannot produce a flight', () => {
    let result = null;
    playOnlineFlight({
      tableBefore: {
        cueBall: { x: Number.NaN, y: 140, visible: true, pocketed: false },
        balls: table.balls
      },
      strike: { vx: Number.NaN, vy: Number.NaN },
      onDone: (r) => { result = r; }
    });
    runFrames();
    assert.ok(result, 'completion callback should run');
    assert.equal(result.ok, false, JSON.stringify(result));
  });
});
