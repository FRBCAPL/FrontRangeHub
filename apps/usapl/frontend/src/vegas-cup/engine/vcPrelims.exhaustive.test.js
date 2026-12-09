import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deriveTournament } from './vcEngine.js';
import { PRELIM_SCHEDULES } from './vcTopology.js';
import { checkInvariants, playPrelimsByBits, runningEvent } from './vcTestKit.js';
import { rankWaitingCandidates } from './vcPrelims.js';

const SCORE_PATTERNS = [
  () => [5, 3],
  (i) => [5 + (i % 3), 2 + ((i * 2) % 4)],
  (i) => [7 - (i % 2), 6 - (i % 2)],
];

function expectedLosses(schedule, positions, bits) {
  const losses = {};
  Object.values(positions).forEach((id) => { losses[id] = 0; });
  schedule.forEach(([, a, b], i) => {
    const loser = (bits >> i) & 1 ? positions[b] : positions[a];
    losses[loser] += 1;
  });
  return losses;
}

describe('preliminary schedules (static)', () => {
  for (const [n, schedule] of Object.entries(PRELIM_SCHEDULES)) {
    it(`${n}-team schedule: every team plays exactly two distinct opponents`, () => {
      const games = {};
      schedule.forEach(([, a, b]) => {
        assert.notEqual(a, b);
        (games[a] ||= []).push(b);
        (games[b] ||= []).push(a);
      });
      assert.equal(Object.keys(games).length, Number(n));
      Object.values(games).forEach((opp) => {
        assert.equal(opp.length, 2);
        assert.notEqual(opp[0], opp[1]);
      });
    });
  }
});

describe('all 56 ordinary preliminary outcomes × division-winner counts 0–4', () => {
  let cases = 0;
  const sizes = {};
  const earlyEnds = [];
  for (const n of [3, 4, 5]) {
    const schedule = PRELIM_SCHEDULES[n];
    for (let bits = 0; bits < 2 ** schedule.length; bits += 1) {
      for (let dw = 0; dw <= 4; dw += 1) {
        it(`${n} prelim teams, outcome ${bits.toString(2).padStart(schedule.length, '0')}, ${dw} division winners`, () => {
          SCORE_PATTERNS.forEach((scores, pi) => {
            const start = runningEvent(dw, n, 11 + bits + pi);
            const positions = start.prelim.positions;
            const s = playPrelimsByBits(start, bits, { scores });
            const view = deriveTournament(s);
            checkInvariants(view);
            if (view.complete && !s.bracket) {
              // Reduced attendance: two eligible teams remained before the
              // preliminaries finished, so both qualify (approved rule 2).
              assert.equal(view.activeTeamIds.length, 2);
              assert.equal(view.qualifierIds.length, 2);
              earlyEnds.push(`${n} prelim, ${dw} DW, outcome ${bits}`);
              return;
            }
            const want = expectedLosses(schedule, positions, bits);
            Object.entries(want).forEach(([id, l]) => {
              assert.equal(view.teamById[id].losses, l, `carried losses for ${id}`);
              assert.equal(view.teamById[id].status === 'eliminated', l >= 2);
            });
            const survivors = Object.keys(want).filter((id) => want[id] < 2);
            const total = dw + survivors.length;
            if (total === 2) {
              assert.ok(view.complete, 'two eligible teams after prelims qualify immediately');
              return;
            }
            const b = s.bracket;
            assert.ok(b, 'bracket generated once prelims resolve');
            const placed = b.slots.filter(Boolean);
            const all = b.waitingTeamId ? [...placed, b.waitingTeamId] : placed;
            assert.equal(all.length, total, 'every eligible team placed once');
            assert.equal(new Set(all).size, total);
            const dwMatches = b.slots.map((id, i) => (id && id.startsWith('dw') ? Math.floor(i / 2) : -1)).filter((m) => m >= 0);
            assert.equal(new Set(dwMatches).size, dw, 'division winners in separate opening matches');
            assert.equal(Boolean(b.waitingTeamId), total === 9, 'waiting team only with nine');
            if (b.waitingTeamId) {
              assert.ok(survivors.includes(b.waitingTeamId));
              const { topTied } = rankWaitingCandidates(survivors, view.prelim.stats);
              assert.ok(topTied.includes(b.waitingTeamId), 'waiting team satisfies tiebreakers');
              assert.ok(survivors.every((id) => want[id] === 1), 'nine-team case is all 1–1');
            }
            if (n === 5 && dw === 4) {
              assert.ok([7, 8, 9].includes(total));
              sizes[total] = (sizes[total] || 0) + 1;
            }
            cases += 1;
          });
        });
      }
    }
  }
  it('reports coverage', () => {
    assert.ok(cases > 0);
    assert.deepEqual(Object.keys(sizes).sort(), ['7', '8', '9']);
    assert.deepEqual([...new Set(earlyEnds.map((e) => e.split(', outcome')[0]))], ['3 prelim, 0 DW']);
    console.log(`prelim cases checked: ${cases}; early two-team endings: ${earlyEnds.length}; 5-team/4-DW sizes`, sizes);
  });
});
