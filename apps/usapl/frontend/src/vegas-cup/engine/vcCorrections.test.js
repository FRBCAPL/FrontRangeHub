import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deriveTournament } from './vcEngine.js';
import { act, must, playPrelimsByBits, runningEvent } from './vcTestKit.js';
import { searchOutcomes, WINNERS_ONLY } from './vcMainSearch.js';

const teamsIn = (view, id) => view.matchById[id].slots.map((s) => s.teamId);
const win = (s, matchId, winnerId) => must(s, 'recordResult', { matchId, result: { kind: 'winner', winnerId } });
const score = (a, b) => ({ kind: 'score', scoreA: a, scoreB: b });

describe('result corrections', () => {
  it('preliminary correction before main play recalculates and regenerates when the field changes', () => {
    let s = playPrelimsByBits(runningEvent(4, 5, 1), 0b01001);
    assert.ok(s.bracket.waitingTeamId);
    const p3 = s.matches.P3;
    const flipped = score(p3.result.scoreB, p3.result.scoreA);
    s = must(s, 'correctResult', { matchId: 'P3', result: flipped });
    const view = deriveTournament(s);
    assert.equal(s.bracket.waitingTeamId, null, 'no longer nine teams');
    assert.equal(s.bracket.fieldIds.length, 8);
    const last = s.history.at(-1);
    assert.equal(last.type, 'correctResult');
    assert.deepEqual(last.data.previous, p3.result);
    assert.ok(last.notes.some((n) => /regenerated/.test(n)));
    assert.equal(view.prelim.standings.filter((r) => r.eliminated).length, 1);
  });

  it('a correction that only changes the waiting team swaps the two teams and keeps every other placement', () => {
    let s = playPrelimsByBits(runningEvent(4, 5, 2), 0b01001, { scores: (i) => [[5, 1], [5, 2], [5, 0], [5, 3], [6, 1]][i] });
    const pos = s.prelim.positions;
    assert.equal(s.bracket.waitingTeamId, pos.B);
    const before = [...s.bracket.slots];
    const p5 = s.matches.P5;
    const eFirst = p5.teams[0] === pos.E;
    s = must(s, 'correctResult', { matchId: 'P5', result: eFirst ? score(4, 3) : score(3, 4) });
    assert.equal(s.bracket.waitingTeamId, pos.E);
    const idx = before.indexOf(pos.E);
    assert.equal(s.bracket.slots[idx], pos.B);
    before.forEach((id, i) => { if (i !== idx) assert.equal(s.bracket.slots[i], id); });
  });

  it('preliminary results lock once main-bracket play starts', () => {
    let s = playPrelimsByBits(runningEvent(4, 5, 3), 0b01001);
    s = must(s, 'startMatch', { matchId: 'M1' });
    const res = act(s, 'correctResult', { matchId: 'P1', result: score(9, 1) });
    assert.equal(res.ok, false);
    assert.equal(res.flagged, true);
    assert.match(res.error, /locked/);
  });

  it('main correction is allowed while no affected match has started, and progression follows', () => {
    let s = playPrelimsByBits(runningEvent(4, 5, 4), 0b00000);
    let view = deriveTournament(s);
    const [a, b] = teamsIn(view, 'M1');
    s = win(s, 'M1', a);
    s = must(s, 'correctResult', { matchId: 'M1', result: { kind: 'winner', winnerId: b } });
    view = deriveTournament(s);
    assert.equal(view.matchById.M5.slots[0].teamId, b);
  });

  it('main correction is blocked and flagged when a downstream match already started', () => {
    let s = playPrelimsByBits(runningEvent(4, 5, 5), 0b00000);
    let view = deriveTournament(s);
    const [a1, b1] = teamsIn(view, 'M1');
    s = win(s, 'M1', a1);
    view = deriveTournament(s);
    s = win(s, 'M2', teamsIn(view, 'M2')[0]);
    s = must(s, 'startMatch', { matchId: 'M5' });
    const res = act(s, 'correctResult', { matchId: 'M1', result: { kind: 'winner', winnerId: b1 } });
    assert.equal(res.ok, false);
    assert.equal(res.flagged, true);
    assert.ok(res.matchIds.includes('M5'));
    const clear = act(s, 'clearResult', { matchId: 'M1' });
    assert.equal(clear.ok, false, 'clearing is guarded the same way');
  });

  it('exhaustive: every single-winner correction is either applied consistently or blocked', () => {
    const base = playPrelimsByBits(runningEvent(4, 5, 6), 0b01001);
    let applied = 0;
    let blocked = 0;
    let leaves = 0;
    searchOutcomes(structuredClone(base), {
      results: WINNERS_ONLY,
      onLeaf: (_view, leafState) => {
        leaves += 1;
        if (leaves % 16) return;
        Object.entries(leafState.matches).forEach(([id, rec]) => {
          if (!id.startsWith('M') || rec.result.kind !== 'winner') return;
          const other = rec.teams.find((t) => t !== rec.result.winnerId);
          const res = act(structuredClone(leafState), 'correctResult', { matchId: id, result: { kind: 'winner', winnerId: other } });
          if (res.ok) {
            applied += 1;
            assert.equal(deriveTournament(res.state).issues.filter((i) => i.type === 'mismatch').length, 0);
          } else {
            blocked += 1;
            assert.equal(res.flagged, true, res.error);
          }
        });
      },
    });
    console.log(`correction checks: applied ${applied}, blocked ${blocked}`);
    assert.ok(applied > 0 && blocked > 0);
  });
});
