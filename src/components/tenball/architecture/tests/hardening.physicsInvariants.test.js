/**
 * Play Pool — Correctness and Multiplayer Hardening.
 * Physics invariants for the current engine after the intentional overlap correction.
 * The engine itself is unchanged by these tests.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStrike,
  simulateUntilRest,
  simulateFrame,
  resolveEqualBallHit,
  hashTableState
} from '../../engine/poolPhysics.js';
import { BALL_SIZE } from '../../constants.js';

function cue(x, y) {
  return {
    x, y, vx: 0, vy: 0, visible: true, isMoving: false,
    spinX: 0, spinY: 0, spinFollow: 0, spinSide: 0,
    rotation: 0, rotationSpeed: 0
  };
}

function ball(id, x, y, vx = 0, vy = 0) {
  return {
    id, x, y, vx, vy, visible: true, pocketed: false,
    wasPocketedBeforeShot: false, isMoving: vx !== 0 || vy !== 0,
    spinX: 0, spinY: 0, rotation: 0, rotationSpeed: 0
  };
}

function rack(spacing) {
  const balls = [];
  let id = 1;
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col <= row; col += 1) {
      balls.push(ball(
        id,
        450 + row * spacing,
        150 - row * spacing * (0.48 / 0.95) + col * spacing
      ));
      id += 1;
    }
  }
  return balls;
}

function finiteTable(c, balls) {
  return [c.x, c.y, c.vx, c.vy, ...balls.flatMap((b) => [b.x, b.y, b.vx ?? 0, b.vy ?? 0])]
    .every((n) => Number.isFinite(n));
}

function breakRack(spacing) {
  const c = cue(100, 150);
  const balls = rack(spacing);
  applyStrike(c, { vx: 40, vy: 0.5 });
  const result = simulateUntilRest(c, balls);
  return { c, balls, result };
}

describe('physics invariants after the overlap correction', () => {
  it('separates a stationary overlap without inventing a collision or velocity', () => {
    const a = ball(1, 300, 150);
    const b = ball(2, 300 + BALL_SIZE * 0.95, 150);
    assert.ok(Math.hypot(b.x - a.x, b.y - a.y) < BALL_SIZE);
    const hit = resolveEqualBallHit(a, b);
    assert.equal(hit, false);
    assert.equal(a.vx, 0);
    assert.equal(a.vy, 0);
    assert.equal(b.vx, 0);
    assert.equal(b.vy, 0);
    assert.ok(Math.hypot(b.x - a.x, b.y - a.y) >= BALL_SIZE);
  });

  it('separates overlapping balls that are moving apart without counting a hit', () => {
    const a = ball(1, 300, 150, -1, 0);
    const b = ball(2, 300 + BALL_SIZE * 0.95, 150, 1, 0);
    assert.equal(resolveEqualBallHit(a, b), false);
    assert.equal(a.vx, -1);
    assert.equal(b.vx, 1);
  });

  it('still resolves an overlap when the balls are approaching', () => {
    const a = ball(1, 300, 150, 2, 0);
    const b = ball(2, 300 + BALL_SIZE * 0.95, 150, 0, 0);
    assert.equal(resolveEqualBallHit(a, b), true);
    assert.ok(b.vx > 0);
  });

  it('does not report a cue contact from a stationary overlap beside the cue path', () => {
    const c = cue(300, 150);
    c.vx = 0;
    const balls = [
      ball(1, 400, 150),
      ball(2, 300 + BALL_SIZE * 0.95, 150)
    ];
    const frame = simulateFrame(c, balls, { contactMade: false });
    const cueContacts = frame.events.filter((e) => e.type === 'first-contact' || (e.type === 'collision' && e.a === 'cue'));
    assert.deepEqual(cueContacts, []);
    assert.equal(frame.contactMade, false);
  });

  it('identifies the apex ball as first contact on the overlapping full rack', () => {
    const { c, balls, result } = breakRack(BALL_SIZE * 0.95);
    assert.equal(result.firstBallHit, 1);
    assert.equal(Boolean(result.timedOut), false);
    assert.ok(result.frames > 0);
    assert.equal(finiteTable(c, balls), true);
    for (let i = 0; i < balls.length; i += 1) {
      for (let j = i + 1; j < balls.length; j += 1) {
        if (!balls[i].visible || !balls[j].visible || balls[i].pocketed || balls[j].pocketed) continue;
        const distance = Math.hypot(balls[i].x - balls[j].x, balls[i].y - balls[j].y);
        assert.ok(distance >= BALL_SIZE - 0.05, `balls ${balls[i].id} and ${balls[j].id} remain overlapped: ${distance}`);
      }
    }
  });

  it('repeats the overlapping full-rack result exactly', () => {
    const first = breakRack(BALL_SIZE * 0.95);
    const second = breakRack(BALL_SIZE * 0.95);
    assert.equal(first.result.frames, second.result.frames);
    assert.equal(hashTableState(first.c, first.balls), hashTableState(second.c, second.balls));
    assert.equal(first.result.frames, 292);
  });

  it('finishes a physically valid non-overlapping rack with finite positions', () => {
    const { c, balls, result } = breakRack(BALL_SIZE + 0.02);
    assert.equal(Boolean(result.timedOut), false);
    assert.equal(result.firstBallHit, 1);
    assert.equal(finiteTable(c, balls), true);
    assert.equal(result.frames, 376);
  });
});
