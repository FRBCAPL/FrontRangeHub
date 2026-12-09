import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deriveTournament } from './vcEngine.js';
import { act, checkInvariants, must, playPrelimsByBits, runningEvent } from './vcTestKit.js';

const ALL_ONE_ONE = 0b01001;
const nineTeam = (seed = 1) => playPrelimsByBits(runningEvent(4, 5, seed), ALL_ONE_ONE);
const teamsIn = (view, id) => view.matchById[id].slots.map((s) => s.teamId);
const win = (s, matchId, winnerId) => must(s, 'recordResult', { matchId, result: { kind: 'winner', winnerId } });

function finishFirstSlot(s) {
  for (let i = 0; i < 40; i += 1) {
    const view = deriveTournament(s);
    checkInvariants(view);
    const next = view.matches.find((m) => m.status === 'ready');
    if (!next) return { s, view };
    s = win(s, next.id, next.slots[0].teamId);
  }
  throw new Error('no finish');
}

describe('withdrawal and disqualification', () => {
  it('before main play: waiting team fills the vacancy with its loss, M8 cancelled, others untouched', () => {
    let s = nineTeam(2);
    const before = [...s.bracket.slots];
    const waiting = s.bracket.waitingTeamId;
    const dw = before.find((id) => id?.startsWith('dw'));
    s = must(s, 'withdrawTeam', { teamId: dw, kind: 'withdrawn' });
    const idx = before.indexOf(dw);
    assert.equal(s.bracket.slots[idx], waiting);
    before.forEach((id, i) => { if (i !== idx) assert.equal(s.bracket.slots[i], id); });
    const view = deriveTournament(s);
    assert.equal(view.matchById.M8.status, 'unused');
    assert.equal(view.teamById[waiting].losses, 1);
    assert.equal(view.teamById[dw].status, 'withdrawn');
    const second = s.bracket.slots.find((id) => id?.startsWith('dw'));
    s = must(s, 'withdrawTeam', { teamId: second, kind: 'disqualified' });
    const v2 = deriveTournament(s);
    assert.equal(v2.teamById[second].status, 'disqualified');
    const bye = v2.main.matches[`M${Math.floor(s.bracket.vacated[0] / 2) + 1}`];
    assert.equal(bye.status, 'bye', 'remaining vacancy becomes a bye');
    assert.equal(v2.teamById[bye.winnerId].wins, 1, 'bye adds no win (only the preliminary win)');
    assert.ok(finishFirstSlot(s).view.complete);
  });

  it('waiting team withdrawing before play cancels M8 without moving anyone', () => {
    let s = nineTeam(3);
    const slots = [...s.bracket.slots];
    s = must(s, 'withdrawTeam', { teamId: s.bracket.waitingTeamId, kind: 'withdrawn' });
    assert.deepEqual(s.bracket.slots, slots);
    assert.equal(deriveTournament(s).matchById.M8.status, 'unused');
  });

  it('after main play starts: no reseeding; the removed team’s matches become byes', () => {
    let s = nineTeam(4);
    let view = deriveTournament(s);
    s = must(s, 'startMatch', { matchId: 'M1' });
    const slots = [...s.bracket.slots];
    const [dw2] = teamsIn(view, 'M2').filter((t) => t.startsWith('dw'));
    const other = teamsIn(view, 'M2').find((t) => t !== dw2);
    s = must(s, 'withdrawTeam', { teamId: dw2, kind: 'withdrawn' });
    assert.deepEqual(s.bracket.slots, slots, 'no movement after play began');
    view = deriveTournament(s);
    assert.equal(view.matchById.M2.status, 'bye');
    assert.equal(view.matchById.M2.winnerId, other);
    assert.equal(view.matchById.M8.status, 'blocked', 'M8 still pending');
  });

  it('during a match: opponent wins by forfeit; the removed team does not enter the lower bracket', () => {
    let s = nineTeam(5);
    let view = deriveTournament(s);
    const [a, b] = teamsIn(view, 'M1');
    const dw = [a, b].find((t) => t.startsWith('dw'));
    const opp = [a, b].find((t) => t !== dw);
    s = must(s, 'startMatch', { matchId: 'M1' });
    s = must(s, 'withdrawTeam', { teamId: dw, kind: 'withdrawn' });
    view = deriveTournament(s);
    assert.equal(s.matches.M1.result.kind, 'forfeit');
    assert.equal(view.matchById.M1.winnerId, opp);
    assert.equal(view.main.m8.from, 'M1', 'first-loss loser is still the M8 selection by match priority');
    assert.equal(view.matchById.M8.status, 'bye', 'M8 involving the removed team is a bye');
    assert.equal(view.matchById.M8.winnerId, s.bracket.waitingTeamId);
    ['M2', 'M3', 'M4'].forEach((id) => {
      const v = deriveTournament(s);
      s = must(s, 'recordResult', { matchId: id, result: { kind: 'winner', winnerId: teamsIn(v, id).find((t) => t.startsWith('dw')) } });
    });
    view = deriveTournament(s);
    assert.equal(view.matchById.M9.slots[0].teamId, s.bracket.waitingTeamId);
  });

  it('during preliminaries: remaining preliminary matches become byes with no win or loss', () => {
    let s = runningEvent(4, 5, 6);
    const pos = s.prelim.positions;
    s = must(s, 'recordResult', { matchId: 'P1', result: { kind: 'score', scoreA: 5, scoreB: 3 } });
    s = must(s, 'withdrawTeam', { teamId: pos.A, kind: 'withdrawn' });
    const view = deriveTournament(s);
    assert.equal(view.matchById.P3.status, 'bye');
    const c = view.prelim.standings.find((r) => r.teamId === pos.C);
    assert.equal(c.wins + c.losses, 0);
    assert.equal(view.teamById[pos.A].status, 'withdrawn');
  });

  it('refuses withdrawal after qualification', () => {
    const { s, view } = finishFirstSlot(nineTeam(7));
    assert.ok(view.complete);
    const res = act(s, 'withdrawTeam', { teamId: view.qualifierIds[0], kind: 'withdrawn' });
    assert.equal(res.ok, false);
    assert.equal(res.flagged, true);
  });
});
