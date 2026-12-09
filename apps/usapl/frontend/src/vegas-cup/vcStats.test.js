import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deriveTournament } from './engine/vcEngine.js';
import { seededRandom } from './engine/vcRandom.js';
import { act, playPrelimsByBits, runningEvent } from './engine/vcTestKit.js';
import { buildResults, resultsText } from './vcStats.js';

/** Random full event with occasional forfeits and one withdrawal. */
function playOut(seed) {
  const rng = seededRandom(seed);
  const dw = seed % 5;
  const prelim = 3 + (seed % 3);
  let s = runningEvent(dw, prelim, seed);
  s = playPrelimsByBits(s, Math.floor(rng() * 32), { scores: (i) => [5 + (i % 3), Math.floor(rng() * 5)] });
  let withdrew = false;
  for (let i = 0; i < 60; i += 1) {
    const v = deriveTournament(s);
    if (v.complete) break;
    const conflict = v.issues.find((x) => x.type === 'placement-conflict');
    if (conflict) { s = act(s, 'resolvePlacement', { matchId: conflict.matchId, teamId: conflict.teamIds[0] }).state || s; continue; }
    const unplaced = v.issues.find((x) => x.type === 'unplaced-team');
    if (unplaced) { s = act(s, 'withdrawTeam', { teamId: unplaced.teamIds[0], kind: 'disqualified' }).state || s; continue; }
    const stop = v.issues.find((x) => x.type === 'stop-match');
    if (stop) { s = act(s, 'unstartMatch', { matchId: stop.matchId }).state || s; continue; }
    if (!withdrew && rng() < 0.03) {
      const alive = v.teams.filter((t) => t.status === 'active');
      const res = act(s, 'withdrawTeam', { teamId: alive[Math.floor(rng() * alive.length)].id, kind: 'withdrawn' });
      if (res.ok) { s = res.state; withdrew = true; continue; }
    }
    const next = v.matches.find((m) => m.status === 'ready' && !m.busyTeamIds.length);
    if (!next) break;
    const [a, b] = next.slots.map((x) => x.teamId);
    const r = rng();
    let result;
    if (r < 0.06) result = { kind: 'forfeit', forfeitTeamId: r < 0.03 ? a : b };
    else if (next.phase === 'prelim') result = { kind: 'score', scoreA: 6, scoreB: 2 };
    else result = { kind: 'winner', winnerId: rng() < 0.5 ? a : b };
    const res = act(s, 'recordResult', { matchId: next.id, result });
    if (!res.ok) break;
    s = res.state;
  }
  return s;
}

describe('results and stats', () => {
  it('stats agree with the engine for every team in 400 random events', () => {
    let complete = 0;
    for (let seed = 1; seed <= 400; seed += 1) {
      const state = playOut(seed);
      const view = deriveTournament(state);
      const r = buildResults(view, state);
      assert.equal(r.standings.length, view.teams.length, `seed ${seed}: every team listed once`);
      assert.equal(new Set(r.standings.map((x) => x.teamId)).size, view.teams.length);
      r.lines.forEach((l) => {
        const t = view.teamById[l.teamId];
        assert.equal(l.prelim.wins + l.bracket.wins, t.wins, `seed ${seed} ${l.name}: wins`);
        assert.equal(l.prelim.losses + l.bracket.losses, t.losses, `seed ${seed} ${l.name}: losses`);
        const ps = view.prelim.stats.get(l.teamId);
        if (ps) assert.equal(l.prelim.pointsFor, ps.pointsFor, `seed ${seed} ${l.name}: prelim points`);
      });
      assert.equal(r.summary.byes, r.lines.reduce((n, l) => n + l.byes, 0));
      assert.equal(r.summary.played, view.matches.filter((m) => m.record?.status === 'complete').length);
      const elim = r.standings.filter((x) => x.group === 'eliminated');
      for (let i = 1; i < elim.length; i += 1) assert.ok(elim[i - 1].stage >= elim[i].stage, `seed ${seed}: later exits rank higher`);
      if (view.complete) {
        complete += 1;
        assert.deepEqual(r.standings.filter((x) => x.place === 'Q').map((x) => x.teamId).sort(), [...view.qualifierIds].sort());
        assert.equal(elim[0]?.place?.replace('T-', ''), elim.length ? '3rd' : undefined);
      }
      assert.match(resultsText(view, r, 'Cup'), /Final standings:/);
    }
    assert.ok(complete > 300, `most random events finish (${complete})`);
  });
});
