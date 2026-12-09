import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deriveTournament } from './vcEngine.js';
import { act, checkInvariants, must, playPrelimsByBits, runningEvent } from './vcTestKit.js';

const teamsIn = (view, id) => view.matchById[id].slots.map((s) => s.teamId);
const openerWith = (view, teamId) => ['M1', 'M2', 'M3', 'M4'].find((id) => teamsIn(view, id).includes(teamId));

function finishFirstSlot(s) {
  for (let i = 0; i < 40; i += 1) {
    const view = deriveTournament(s);
    checkInvariants(view);
    const next = view.matches.find((m) => m.status === 'ready');
    if (!next) return { s, view };
    s = must(s, 'recordResult', { matchId: next.id, result: { kind: 'winner', winnerId: next.slots[0].teamId } });
  }
  throw new Error('no finish');
}

describe('forfeits', () => {
  it('single forfeit: one loss, one win, no invented score, no automatic withdrawal', () => {
    let s = runningEvent(4, 5, 1);
    const pos = s.prelim.positions;
    s = must(s, 'recordResult', { matchId: 'P1', result: { kind: 'forfeit', forfeitTeamId: pos.A } });
    const view = deriveTournament(s);
    const a = view.prelim.standings.find((r) => r.teamId === pos.A);
    const b = view.prelim.standings.find((r) => r.teamId === pos.B);
    assert.deepEqual([a.losses, a.pointsFor, a.played], [1, 0, 0]);
    assert.deepEqual([b.wins, b.pointsFor, b.forfeitWins], [1, 0, 1]);
    assert.equal(view.teamById[pos.A].status, 'active');
  });

  it('double forfeit in preliminaries: both teams take a loss, neither wins', () => {
    let s = runningEvent(4, 5, 2);
    const pos = s.prelim.positions;
    s = must(s, 'recordResult', { matchId: 'P1', result: { kind: 'double-forfeit' } });
    const view = deriveTournament(s);
    assert.equal(view.teamById[pos.A].losses, 1);
    assert.equal(view.teamById[pos.B].losses, 1);
    assert.equal(view.teamById[pos.A].wins + view.teamById[pos.B].wins, 0);
  });

  it('double forfeit, one eligible team: it drops to the lower bracket, the other is eliminated, winner slot vacant', () => {
    let s = playPrelimsByBits(runningEvent(4, 5, 3), 0b01001);
    let view = deriveTournament(s);
    const [x, y] = teamsIn(view, 'M1');
    const dw = [x, y].find((t) => t.startsWith('dw'));
    const pre = [x, y].find((t) => t !== dw);
    s = must(s, 'recordResult', { matchId: 'M1', result: { kind: 'double-forfeit' } });
    view = deriveTournament(s);
    assert.equal(view.teamById[pre].status, 'eliminated');
    assert.equal(view.teamById[dw].losses, 1);
    assert.equal(view.main.m8.from, 'M1');
    assert.equal(view.matchById.M5.slots[0].kind, 'vacant');
    assert.ok(finishFirstSlot(s).view.complete);
  });

  it('double forfeit, two eligible teams, one lower position: flagged, never guessed', () => {
    let s = playPrelimsByBits(runningEvent(4, 5, 4), 0b11111);
    const pos = s.prelim.positions;
    let view = deriveTournament(s);
    assert.equal(view.teamById[pos.A].losses, 0, 'A went 2–0');
    const m = openerWith(view, pos.A);
    const dw = teamsIn(view, m).find((t) => t !== pos.A);
    s = must(s, 'recordResult', { matchId: m, result: { kind: 'double-forfeit' } });
    view = deriveTournament(s);
    const conflict = view.issues.find((i) => i.type === 'placement-conflict');
    assert.ok(conflict && conflict.blocking);
    assert.deepEqual([...conflict.teamIds].sort(), [dw, pos.A].sort());
    assert.equal(view.teamById[dw].status, 'active');
    assert.equal(view.teamById[pos.A].status, 'active');
    assert.equal(view.matchById.M9.status, 'blocked', 'lower round A is never paired around an open conflict');
    assert.equal(view.matchById.M10.status, 'blocked');
    s = must(s, 'resolvePlacement', { matchId: m, teamId: dw });
    view = deriveTournament(s);
    assert.ok(view.issues.some((i) => i.type === 'unplaced-team' && i.teamIds[0] === pos.A));
    s = must(s, 'withdrawTeam', { teamId: pos.A, kind: 'withdrawn' });
    const end = finishFirstSlot(s).view;
    assert.ok(end.complete, end.issues.map((i) => i.message).join(' | '));
  });

  it('double forfeit in the lower bracket eliminates both; the next slot is a confirmed vacancy', () => {
    let s = playPrelimsByBits(runningEvent(4, 5, 5), 0b00000);
    let view = deriveTournament(s);
    ['M1', 'M2', 'M3', 'M4'].forEach((id) => {
      const dw = teamsIn(view, id).find((t) => t.startsWith('dw'));
      const other = teamsIn(view, id).find((t) => t !== dw);
      s = must(s, 'recordResult', { matchId: id, result: { kind: 'winner', winnerId: other } });
      view = deriveTournament(s);
    });
    assert.equal(view.matchById.M9.status, 'ready');
    const [l1, l2] = teamsIn(view, 'M9');
    s = must(s, 'recordResult', { matchId: 'M9', result: { kind: 'double-forfeit' } });
    view = deriveTournament(s);
    assert.equal(view.teamById[l1].status, 'eliminated');
    assert.equal(view.teamById[l2].status, 'eliminated');
    assert.equal(view.matchById.M9.winnerId, null);
    assert.equal(act(s, 'recordResult', { matchId: 'M9', result: { kind: 'double-forfeit' } }).ok, false);
    ['M10', 'M5', 'M6'].forEach((id) => {
      s = must(s, 'recordResult', { matchId: id, result: { kind: 'winner', winnerId: teamsIn(deriveTournament(s), id)[0] } });
    });
    view = deriveTournament(s);
    const roundB = [...teamsIn(view, 'M11'), ...teamsIn(view, 'M12')];
    assert.ok(!roundB.includes(l1) && !roundB.includes(l2), 'neither double-forfeit team advances');
    assert.ok(roundB.filter(Boolean).length >= 1, 'round B was paired');
  });
});
