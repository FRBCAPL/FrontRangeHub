import test from 'node:test';
import assert from 'node:assert/strict';
import { isMatchFormat, summarizeGamesAndMatches } from './gamesAndMatches.js';

test('match = race to 2+ or best of 3+', () => {
  assert.equal(isMatchFormat('single'), false);
  assert.equal(isMatchFormat('race-1'), false);
  assert.equal(isMatchFormat('race-2'), true);
  assert.equal(isMatchFormat('race-7'), true);
  assert.equal(isMatchFormat('bestof-1'), false);
  assert.equal(isMatchFormat('bestof-3'), true);
  assert.equal(isMatchFormat('race-?'), false);
});

test('races add their racks as games; singles count one game from the result', () => {
  const s = summarizeGamesAndMatches([
    { mode: 'solo_cpu', match_format: 'race-5', result: 'win', my_seat: 1, wins: { 1: 5, 2: 3 } },
    { mode: 'online_private', match_format: 'race-3', result: 'loss', my_seat: 2, wins: { 1: 3, 2: 1 } },
    // Single-game rows carry a running session tally in wins — ignored.
    { mode: 'solo_cpu', match_format: 'single', result: 'win', my_seat: 1, wins: { 1: 4, 2: 2 } },
    { mode: 'local_h2h', match_format: 'single', result: 'draw', my_seat: 1, wins: null }
  ]);
  assert.deepEqual(s.matches, { played: 2, won: 1, lost: 1 });
  assert.deepEqual(s.games, { played: 14, won: 7, lost: 6, tied: 1 });
  assert.deepEqual(s.byMode.solo_cpu.games, { played: 9, won: 6, lost: 3, tied: 0 });
  assert.equal(s.byMode.online_private.matches.lost, 1);
});

test('race-1 counts as a single game', () => {
  const s = summarizeGamesAndMatches([
    { mode: 'solo_cpu', match_format: 'race-1', result: 'loss', my_seat: 1, wins: { 1: 0, 2: 1 } }
  ]);
  assert.equal(s.matches.played, 0);
  assert.deepEqual(s.games, { played: 1, won: 0, lost: 1, tied: 0 });
});
