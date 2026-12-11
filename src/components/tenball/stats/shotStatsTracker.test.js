import test from 'node:test';
import assert from 'node:assert/strict';
import { createShotStatsTracker } from './shotStatsTracker.js';

let seq = 0;
function shotEvent({
  shooter,
  next = shooter,
  isBreakShot = false,
  isPushOut = false,
  pocketed = [],
  cueScratched = false,
  foul = false,
  before = 9,
  winner = null
}) {
  seq += 1;
  return {
    type: 'settlement-committed',
    payload: {
      shotId: `s${seq}`,
      outcomes: foul ? [{ type: 'foul', code: 'scratch', player: shooter }] : [],
      pendingDecision: false,
      gameTerminal: winner ? { kind: 'rack-win', winner } : null,
      rulesSnapshot: { shooter: next },
      shot: { shooter, isBreakShot, isPushOut, pocketed, cueScratched, objectBallsBefore: before }
    }
  };
}

test('break and run: breaker never leaves the table', () => {
  const t = createShotStatsTracker({ discipline: 'nineball' });
  t.onEvent(shotEvent({ shooter: 1, isBreakShot: true, pocketed: [3, 5] }));
  t.onEvent(shotEvent({ shooter: 1, pocketed: [1], before: 7 }));
  t.onEvent(shotEvent({ shooter: 1, pocketed: [9], before: 6, winner: 1 }));
  const s = t.summary(1);
  assert.equal(s.breakAndRuns, 1);
  assert.equal(s.runOuts, 0);
  assert.equal(s.breaks, 1);
  assert.equal(s.breakBalls, 2);
  assert.equal(s.breaksMade, 1);
  assert.equal(s.bestTurn, 4);
  assert.equal(s.racksWon, 1);
  assert.equal(t.summary(2).racksPlayed, 1);
});

test('run-out: opponent comes to the table and wins in one turn', () => {
  const t = createShotStatsTracker({ discipline: 'eightball' });
  t.onEvent(shotEvent({ shooter: 1, isBreakShot: true, pocketed: [], next: 2, before: 15 }));
  t.onEvent(shotEvent({ shooter: 2, pocketed: [1], before: 15 }));
  t.onEvent(shotEvent({ shooter: 2, pocketed: [8], before: 6, winner: 2 }));
  assert.equal(t.summary(2).runOuts, 1);
  assert.equal(t.summary(2).breakAndRuns, 0);
  assert.equal(t.summary(1).dryBreaks, 1);
});

test('short finish (fewer than 3 balls at turn start) is not a run-out', () => {
  const t = createShotStatsTracker({ discipline: 'nineball' });
  t.onEvent(shotEvent({ shooter: 1, isBreakShot: true, pocketed: [2] }));
  t.onEvent(shotEvent({ shooter: 1, pocketed: [], next: 2, before: 8 }));
  t.onEvent(shotEvent({ shooter: 2, pocketed: [9], before: 2, winner: 2 }));
  assert.equal(t.summary(2).runOuts, 0);
  assert.equal(t.summary(2).racksWon, 1);
});

test('golden break, break scratch and fouls', () => {
  const t = createShotStatsTracker({ discipline: 'nineball' });
  t.onEvent(shotEvent({ shooter: 2, isBreakShot: true, pocketed: [9], winner: 2 }));
  assert.equal(t.summary(2).goldenBreaks, 1);
  assert.equal(t.summary(2).breakAndRuns, 0);
  t.onEvent(shotEvent({ shooter: 1, isBreakShot: true, cueScratched: true, foul: true, next: 2 }));
  assert.equal(t.summary(1).breakScratches, 1);
  assert.equal(t.summary(1).fouls, 1);
  assert.equal(t.summary(1).scratches, 1);
});

test('push-out in the rack blocks break-and-run credit; duplicate shots ignored', () => {
  const t = createShotStatsTracker({ discipline: 'nineball' });
  t.onEvent(shotEvent({ shooter: 1, isBreakShot: true, pocketed: [4] }));
  t.onEvent(shotEvent({ shooter: 1, isPushOut: true, before: 8 }));
  const win = shotEvent({ shooter: 1, pocketed: [9], before: 8, winner: 1 });
  t.onEvent(win);
  t.onEvent(win);
  assert.equal(t.summary(1).breakAndRuns, 0);
  assert.equal(t.summary(1).racksWon, 1);
});

test('resumed mid-rack: no run credit for the partial rack', () => {
  const t = createShotStatsTracker({ discipline: 'tenball' });
  t.onEvent(shotEvent({ shooter: 1, pocketed: [10], before: 5, winner: 1 }));
  assert.equal(t.summary(1).runOuts, 0);
  assert.equal(t.summary(1).racksWon, 1);
});

test('straight pool keeps the rules high run; no rack-run stats', () => {
  const t = createShotStatsTracker({ discipline: 'straightpool' });
  const ev = shotEvent({ shooter: 1, isBreakShot: true, pocketed: [] , next: 2 });
  ev.payload.rulesSnapshot.straight = { highRun: { 1: 0, 2: 0 } };
  t.onEvent(ev);
  const ev2 = shotEvent({ shooter: 2, pocketed: [1] });
  ev2.payload.rulesSnapshot.straight = { highRun: { 1: 0, 2: 23 } };
  t.onEvent(ev2);
  assert.equal(t.summary(2).highRun, 23);
  assert.equal(t.summary(2).breakAndRuns, 0);
});
