import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { UPPER_MATCH_IDS } from './vcTopology.js';
import { outcomeOf } from './vcOutcome.js';
import { feasibleArrangements, searchOutcomes, WINNERS_ONLY } from './vcMainSearch.js';

/** Independent statement of the M8 rule: lowest-numbered upper match whose loser had no prior loss. */
function expectedM8Opponent(state, prelimLosses) {
  for (const id of UPPER_MATCH_IDS) {
    const rec = state.matches[id];
    if (!rec || rec.status !== 'complete') continue;
    const loser = outcomeOf(rec).loserIds[0];
    if ((prelimLosses[loser] || 0) === 0) return { id, loser };
  }
  return null;
}

describe('main bracket — every winner outcome for every feasible arrangement', () => {
  const arrangements = feasibleArrangements();
  const totals = { arrangements: arrangements.length, leaves: 0, m8Played: 0, earlyEnd: 0, allDwWonOpeners: 0 };

  it(`enumerates ${arrangements.length} distinct starting arrangements`, () => {
    assert.ok(arrangements.length > 100);
    assert.ok(arrangements.some((a) => a.sig.endsWith('+W')));
  });

  const groups = {};
  arrangements.forEach((a) => {
    const key = `${a.n} prelim teams, ${a.dw} division winners${a.sig.endsWith('+W') ? ', waiting team' : ''}`;
    (groups[key] ||= []).push(a);
  });

  for (const [key, list] of Object.entries(groups)) {
    it(`${key}: ${list.length} arrangement(s)`, () => {
      list.forEach((arr) => {
        const state = structuredClone(arr.state);
        const prelimLosses = {};
        state.teams.forEach((t) => { prelimLosses[t.id] = 0; });
        Object.entries(state.matches).forEach(([id, rec]) => {
          if (id.startsWith('P') && rec.status === 'complete') {
            outcomeOf(rec).loserIds.forEach((l) => { prelimLosses[l] += 1; });
          }
        });
        const waiting = state.bracket.waitingTeamId;
        searchOutcomes(state, {
          results: WINNERS_ONLY,
          onLeaf: (view, leafState) => {
            totals.leaves += 1;
            const ctx = `${arr.sig} :: ${JSON.stringify(Object.fromEntries(Object.entries(leafState.matches).map(([k, v]) => [k, v.result])))}`;
            assert.ok(view.complete, `tournament did not finish: ${ctx} :: ${view.issues.map((i) => i.message).join(' | ')}`);
            assert.equal(view.qualifierIds.length, 2, ctx);
            assert.equal(view.issues.filter((i) => i.blocking).length, 0, ctx);
            view.teams.forEach((t) => {
              if (!view.qualifierIds.includes(t.id)) assert.equal(t.status, 'eliminated', `${t.id} left over: ${ctx}`);
            });
            const w7 = view.matchById.M7;
            const w14 = view.matchById.M14;
            if (w7.status === 'complete' && w14.status === 'complete') {
              assert.deepEqual([...view.qualifierIds].sort(), [w7.winnerId, w14.winnerId].sort(), ctx);
            } else {
              totals.earlyEnd += 1;
            }
            const m8 = leafState.matches.M8;
            if (m8) {
              totals.m8Played += 1;
              assert.ok(waiting, 'M8 only with a waiting team');
              const want = expectedM8Opponent(leafState, prelimLosses);
              assert.ok(want, ctx);
              assert.ok(m8.teams.includes(want.loser) && m8.teams.includes(waiting), `M8 opponent wrong: ${ctx}`);
              const opened = ['M1', 'M2', 'M3', 'M4'].every((id) => {
                const rec = leafState.matches[id];
                return rec && rec.result.winnerId?.startsWith('dw');
              });
              if (opened && arr.dw === 4) {
                totals.allDwWonOpeners += 1;
                assert.equal(want.id, 'M5', 'all four division winners won: M8 uses loser of M5');
              }
            } else if (waiting) {
              assert.ok(view.complete, 'waiting team present but M8 never played');
            }
          },
        });
      });
    });
  }

  it('reports totals', () => {
    console.log('main-bracket exhaustive totals', totals);
    assert.ok(totals.leaves > 0);
    assert.ok(totals.m8Played > 0);
  });
});
