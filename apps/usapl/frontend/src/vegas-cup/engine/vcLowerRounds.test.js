import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deriveTournament } from './vcEngine.js';
import { MAIN_MATCHES } from './vcTopology.js';
import { feasibleArrangements, searchOutcomes, WINNERS_ONLY } from './vcMainSearch.js';

const ROUND_FEEDERS = {
  A: ['M1', 'M2', 'M3', 'M4'],
  B: ['M5', 'M6', 'M9', 'M10'],
  C: ['M11', 'M12'],
  D: ['M13', 'M7'],
};
const BEFORE = {
  A: ['M1', 'M2', 'M3', 'M4', 'M8'],
  B: ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M8', 'M9', 'M10'],
  C: ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M8', 'M9', 'M10', 'M11', 'M12'],
  D: ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10', 'M11', 'M12', 'M13'],
};
const LOWER = MAIN_MATCHES.filter((d) => d.round);

const byeTeam = (m) => (!m.record && (m.status === 'bye' || m.status === 'carried') ? m.winnerId : null);
const visibleByeTeam = (m) => (!m.record && m.status === 'bye' ? m.winnerId : null);

function byesBefore(view, round) {
  const counts = new Map();
  BEFORE[round].forEach((id) => {
    const t = byeTeam(view.matchById[id]);
    if (t) counts.set(t, (counts.get(t) || 0) + 1);
  });
  return counts;
}

function checkRounds(view, tally) {
  for (const round of ['A', 'B', 'C', 'D']) {
    const matches = LOWER.filter((d) => d.round === round).map((d) => view.matchById[d.id]);
    const live = matches.filter((m) => ['ready', 'in-progress', 'complete'].includes(m.status));
    if (live.length) {
      ROUND_FEEDERS[round].forEach((f) => {
        const fm = view.matchById[f];
        assert.ok(fm.resolved || fm.status === 'unused', `round ${round} playable before ${f} resolved`);
      });
    }
    const bye = matches.find((m) => m.repaired && byeTeam(m));
    if (!bye) continue;
    const counts = byesBefore(view, round);
    const mine = counts.get(bye.winnerId) || 0;
    matches.forEach((m) => (m.assigned || []).forEach((id) => {
      if (id === bye.winnerId) return;
      assert.ok(mine <= (counts.get(id) || 0), `round ${round}: bye went to a team with more byes than ${id}`);
    }));
    tally.repairedByes += 1;
  }
}

describe('lower bracket re-pairing', () => {
  it('full rounds use the published pairings', () => {
    const arrangements = feasibleArrangements();
    let checked = 0;
    for (const a of arrangements) {
      searchOutcomes(structuredClone(a.state), {
        results: WINNERS_ONLY,
        onLeaf: () => {},
        onNode: (view) => {
          const m9 = view.matchById.M9;
          const m11 = view.matchById.M11;
          if (m9.status === 'ready' && !m9.repaired) {
            const from = m9.origins.map((o) => o.from);
            assert.ok(['M1', 'M8'].includes(from[0]) && ['M2', 'M8'].includes(from[1]), `M9 from ${from}`);
            const m10 = view.matchById.M10.origins.map((o) => o?.from);
            assert.ok(['M3', 'M8'].includes(m10[0]) && ['M4', 'M8'].includes(m10[1]), `M10 from ${m10}`);
            checked += 1;
          }
          if (m11.status === 'ready' && !m11.repaired) {
            assert.equal(m11.origins[0].from, 'M9');
            assert.equal(m11.origins[1].from === 'M6' || m11.origins[1].from === 'M8', true);
            assert.equal(view.matchById.M12.origins[0]?.from, 'M10');
          }
        },
      });
      if (checked > 400) break;
    }
    assert.ok(checked > 0, 'some full rounds were seen');
  });

  it('every reachable bracket: byes go to the fewest-bye team, rounds wait for their feeders, two qualifiers', () => {
    const tally = { arrangements: 0, leaves: 0, repairedByes: 0, twoLowerByes: 0, maxLowerByes: 0 };
    for (const a of feasibleArrangements()) {
      tally.arrangements += 1;
      searchOutcomes(structuredClone(a.state), {
        results: WINNERS_ONLY,
        onNode: (view) => checkRounds(view, tally),
        onLeaf: (view) => {
          tally.leaves += 1;
          assert.ok(view.complete, `arrangement ${a.sig} did not finish`);
          assert.equal(view.qualifierIds.length, 2);
          const lowerByes = new Map();
          LOWER.forEach((d) => {
            const t = visibleByeTeam(view.matchById[d.id]);
            if (t) lowerByes.set(t, (lowerByes.get(t) || 0) + 1);
          });
          const most = Math.max(0, ...lowerByes.values());
          tally.maxLowerByes = Math.max(tally.maxLowerByes, most);
          if (most >= 2) tally.twoLowerByes += 1;
        },
      });
    }
    console.log(`lower re-pairing tally ${JSON.stringify(tally)}`);
    assert.ok(tally.repairedByes > 0);
  });

  it('pairings are reproducible: same state, same bracket', () => {
    const a = feasibleArrangements()[37];
    const v1 = deriveTournament(structuredClone(a.state));
    const v2 = deriveTournament(structuredClone(a.state));
    assert.deepEqual(v1.matches.map((m) => [m.id, m.status, m.slots]), v2.matches.map((m) => [m.id, m.status, m.slots]));
  });
});
