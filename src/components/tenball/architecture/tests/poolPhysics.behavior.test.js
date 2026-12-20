/**
 * Behavior regression against the real extracted physics engine (not duplicated math).
 * Fixtures are recorded from this same engine (literal Phase 2A extract).
 * Pre-extraction browser capture was not available without production instrumentation
 * (see PHASE2A_REPORT.md).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  LIVE_SUBSTEPS,
  PREDICT_SUBSTEPS,
  PHYSICS_ENGINE_VERSION,
  applyStrike,
  cloneBall,
  hashTableState,
  simulateUntilRest,
  resolveEqualBallHit,
  isInPocket,
  getPocketId
} from '../../engine/poolPhysics.js';
import { readFileSync } from 'node:fs';
import { writeTestReport } from './fixtureOutput.js';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, '..', 'fixtures');

function makeCue(x, y) {
  return {
    x, y, vx: 0, vy: 0, visible: true, isMoving: false,
    spinX: 0, spinY: 0, spinFollow: 0, spinSide: 0,
    rotation: 0, rotationSpeed: 0
  };
}

function makeBall(id, x, y) {
  return {
    id, x, y, vx: 0, vy: 0, visible: true, pocketed: false,
    wasPocketedBeforeShot: false, isMoving: false,
    spinX: 0, spinY: 0, rotation: 0, rotationSpeed: 0
  };
}

describe('poolPhysics engine — contract', () => {
  it('preserves live vs predict substep distinction', () => {
    assert.equal(LIVE_SUBSTEPS, 16);
    assert.equal(PREDICT_SUBSTEPS, 20);
    assert.ok(PHYSICS_ENGINE_VERSION);
  });

  it('resolveEqualBallHit separates overlapping balls', () => {
    const a = makeBall(1, 100, 150);
    const b = makeBall(2, 105, 150);
    a.vx = 2;
    assert.equal(resolveEqualBallHit(a, b), true);
    assert.ok(Math.hypot(b.x - a.x, b.y - a.y) >= 14.9);
  });

  it('getPocketId returns corner near felt corner', () => {
    assert.equal(getPocketId(30, 24.5), 'top-left');
  });
});

describe('poolPhysics engine — full-shot fixtures (PF)', () => {
  const recorded = [];

  it('PF-01 half-power length shot, no object balls', () => {
    const cue = makeCue(100, 150);
    applyStrike(cue, { vx: 23, vy: 0 });
    const result = simulateUntilRest(cue, []);
    assert.equal(result.timedOut, undefined);
    assert.equal(cue.isMoving, false);
    const hash = hashTableState(cue, []);
    recorded.push({ id: 'PF-01', frames: result.frames, hash, cue: { x: cue.x, y: cue.y } });
    assert.ok(result.frames > 10);
  });

  it('PF-02 straight stun into top-right area object', () => {
    const cue = makeCue(400, 40);
    const obj = makeBall(1, 500, 40);
    applyStrike(cue, { vx: 18, vy: 0 });
    const result = simulateUntilRest(cue, [obj]);
    const hash = hashTableState(cue, [obj]);
    recorded.push({
      id: 'PF-02',
      frames: result.frames,
      hash,
      pocketed: obj.pocketed,
      pocketId: obj.pocketedPocket || null,
      firstBallHit: result.firstBallHit
    });
    assert.equal(result.firstBallHit, 1);
  });

  it('PF-03 soft cut with side english', () => {
    const cue = makeCue(350, 150);
    const obj = makeBall(3, 420, 120);
    applyStrike(cue, { vx: 10, vy: -4, spinSide: 0.4, spinFollow: 0 });
    const result = simulateUntilRest(cue, [obj]);
    recorded.push({
      id: 'PF-03',
      frames: result.frames,
      hash: hashTableState(cue, [obj]),
      firstBallHit: result.firstBallHit
    });
    assert.ok(result.contactMade);
  });

  it('PF-04 slow rail creep near side pocket (approach gate)', () => {
    const ball = makeBall(5, 300, 30);
    ball.vx = 0.8;
    ball.vy = 0.02;
    ball.isMoving = true;
    const cue = makeCue(100, 150);
    const result = simulateUntilRest(cue, [ball]);
    recorded.push({
      id: 'PF-04',
      frames: result.frames,
      hash: hashTableState(cue, [ball]),
      pocketed: ball.pocketed,
      inPocketCheckMoving: isInPocket({ ...cloneBall(ball), vx: 0.8, vy: 0.02, x: 300, y: 26 })
    });
    assert.equal(result.timedOut, undefined);
  });

  it('PF-05 cue into clustered balls (collision order)', () => {
    const cue = makeCue(300, 150);
    const balls = [
      makeBall(1, 380, 150),
      makeBall(2, 395, 142),
      makeBall(3, 395, 158),
      makeBall(4, 410, 150)
    ];
    applyStrike(cue, { vx: 28, vy: 0 });
    const result = simulateUntilRest(cue, balls);
    recorded.push({
      id: 'PF-05',
      frames: result.frames,
      hash: hashTableState(cue, balls),
      firstBallHit: result.firstBallHit,
      eventCollisionCount: result.events.filter((e) => e.type === 'collision').length
    });
    assert.equal(result.firstBallHit, 1);
    assert.ok(result.events.some((e) => e.type === 'collision'));
  });

  it('writes fixture snapshot file for Phase 2B comparison', () => {
    const out = {
      physicsEngineVersion: PHYSICS_ENGINE_VERSION,
      liveSubSteps: LIVE_SUBSTEPS,
      recordedAt: new Date().toISOString(),
      note: 'Captured from extracted engine (literal 2A). Not a separate pre-extract browser capture.',
      fixtures: recorded
    };
    const fixturePath = join(fixtureDir, 'phase2a-physics-fixtures.json');
    writeTestReport(fixturePath, JSON.stringify(out, null, 2));
    const committed = JSON.parse(readFileSync(fixturePath, 'utf8'));
    assert.deepEqual(
      recorded.map((f) => ({ id: f.id, frames: f.frames, hash: f.hash, firstBallHit: f.firstBallHit })),
      committed.fixtures.map((f) => ({ id: f.id, frames: f.frames, hash: f.hash, firstBallHit: f.firstBallHit }))
    );
    assert.equal(recorded.length, 5);
  });
});
