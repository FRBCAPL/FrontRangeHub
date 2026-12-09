import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deriveTournament } from './vcEngine.js';
import { must, playPrelimsByBits, runningEvent } from './vcTestKit.js';
import { relocateForWithdrawal } from './vcSeeding.js';
import { seededRandom } from './vcRandom.js';

// Winners: P1 A, P2 D, P3 C, P4 B, P5 E. Losers: P1 B, P2 C, P3 A, P4 E, P5 D.
const ALL_ONE_ONE = 0b01001;

function waitingFor(scoreList, seed = 1) {
  const start = runningEvent(4, 5, seed);
  const s = playPrelimsByBits(start, ALL_ONE_ONE, { scores: (i) => scoreList[i], rng: seededRandom(seed * 13) });
  return { s, pos: start.prelim.positions, view: deriveTournament(s) };
}

describe('waiting-team selection', () => {
  it('1. smallest winning margin', () => {
    const { s, pos } = waitingFor([[5, 1], [5, 2], [5, 0], [5, 3], [6, 1]]);
    assert.equal(s.bracket.waitingTeamId, pos.B);
  });

  it('2. tie on margin → lowest combined signed point differential', () => {
    const { s, pos } = waitingFor([[5, 3], [6, 2], [6, 2], [6, 4], [6, 2]]);
    assert.equal(s.bracket.waitingTeamId, pos.A, 'A: +2 −4 = −2 beats B: +2 −2 = 0');
    assert.equal(s.bracket.waitingDraw.randomDraw, false);
  });

  it('3. tie on margin and differential → lowest total points scored', () => {
    const { s, pos } = waitingFor([[5, 3], [7, 5], [9, 7], [4, 2], [8, 6]]);
    assert.equal(s.bracket.waitingTeamId, pos.B, 'B scored 7, the fewest');
  });

  it('4. complete tie → recorded random draw', () => {
    const chosen = new Set();
    for (let seed = 1; seed <= 40; seed += 1) {
      const { s } = waitingFor([[5, 3], [5, 3], [5, 3], [5, 3], [5, 3]], seed);
      assert.equal(s.bracket.waitingDraw.randomDraw, true);
      assert.equal(s.bracket.waitingDraw.tiedIds.length, 5);
      assert.ok(s.bracket.waitingDraw.tiedIds.includes(s.bracket.waitingTeamId));
      chosen.add(s.bracket.waitingTeamId);
    }
    assert.ok(chosen.size >= 3, 'random draw reaches different teams');
  });

  it('forfeit victory counts as a zero-point winning margin; no scores invented', () => {
    let s = runningEvent(4, 5, 8);
    const pos = s.prelim.positions;
    const view0 = deriveTournament(s);
    const winners = [pos.A, pos.D, pos.C, pos.B];
    view0.prelim.matches.slice(0, 4).forEach((m, i) => {
      const firstWins = m.slots[0].teamId === winners[i];
      s = must(s, 'recordResult', { matchId: m.id, result: { kind: 'score', scoreA: firstWins ? 3 : 2, scoreB: firstWins ? 2 : 3 } });
    });
    s = must(s, 'recordResult', { matchId: 'P5', result: { kind: 'forfeit', forfeitTeamId: pos.D } });
    assert.equal(s.bracket.waitingTeamId, pos.E);
    const e = deriveTournament(s).prelim.standings.find((r) => r.teamId === pos.E);
    assert.equal(e.pointsFor, 2, 'only the played match contributes points');
    assert.equal(e.forfeitWins, 1);
  });

  it('random choice among multiple vacancies', () => {
    const bracket = { slots: ['a', 'b', null, 'd', null, 'f', 'g', 'h'], waitingTeamId: 'w', fieldIds: [], vacated: [2, 4] };
    const targets = new Set();
    for (let seed = 1; seed <= 30; seed += 1) {
      const r = relocateForWithdrawal(bracket, 'nobody', seededRandom(seed));
      const idx = r.bracket.slots.indexOf('w');
      assert.ok([2, 4].includes(idx));
      assert.equal(r.bracket.waitingTeamId, null);
      targets.add(idx);
    }
    assert.equal(targets.size, 2);
  });
});
