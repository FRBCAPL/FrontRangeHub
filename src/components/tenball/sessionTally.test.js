import test from 'node:test';
import assert from 'node:assert/strict';
import { nextSessionTally, readSessionScores } from './sessionTally.js';

function hud() {
  let seen = null;
  const score = { 1: 0, 2: 0 };
  return {
    score,
    resume(matchId, wins, saved) {
      seen = { matchId, 1: wins[1], 2: wins[2] };
      Object.assign(score, readSessionScores(saved, wins));
    },
    push(wins, matchId) {
      const r = nextSessionTally(seen, wins, matchId);
      seen = r.seen;
      score[1] += r.delta[1];
      score[2] += r.delta[2];
    }
  };
}

test('single-game tally survives play-again, duplicates, and resume', () => {
  const h = hud();
  h.push({ 1: 0, 2: 0 }, 'm1');
  h.push({ 1: 1, 2: 0 }, 'm1');
  h.push({ 1: 1, 2: 0 }, 'm1');
  assert.deepEqual(h.score, { 1: 1, 2: 0 });

  h.push({ 1: 0, 2: 0 }, 'm2');
  assert.deepEqual(h.score, { 1: 1, 2: 0 });
  h.push({ 1: 1, 2: 0 }, 'm2');
  assert.deepEqual(h.score, { 1: 2, 2: 0 });

  h.push({ 1: 0, 2: 0 }, 'm3');
  const saved = { ...h.score };

  const r = hud();
  r.resume('m3', { 1: 0, 2: 0 }, saved);
  r.push({ 1: 0, 2: 0 }, 'm3');
  assert.deepEqual(r.score, { 1: 2, 2: 0 });
  r.push({ 1: 0, 2: 1 }, 'm3');
  assert.deepEqual(r.score, { 1: 2, 2: 1 });
});

test('missing match ids still count each new win once', () => {
  const h = hud();
  h.push({ 1: 0, 2: 1 }, null);
  h.push({ 1: 0, 2: 0 }, null);
  h.push({ 1: 0, 2: 1 }, null);
  assert.deepEqual(h.score, { 1: 0, 2: 2 });
});

test('readSessionScores rejects bad saves and never goes below engine wins', () => {
  assert.deepEqual(readSessionScores(undefined, { 1: 1, 2: 0 }), { 1: 1, 2: 0 });
  assert.deepEqual(readSessionScores({ 1: 'x', 2: 3 }, { 1: 0, 2: 0 }), { 1: 0, 2: 0 });
  assert.deepEqual(readSessionScores({ 1: -1, 2: 3 }, { 1: 0, 2: 0 }), { 1: 0, 2: 0 });
  assert.deepEqual(readSessionScores({ 1: 4, 2: 0 }, { 1: 0, 2: 1 }), { 1: 4, 2: 1 });
});
