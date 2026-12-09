import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deriveTournament } from './vcEngine.js';
import { act, checkInvariants, must, playPrelimsByBits, runningEvent } from './vcTestKit.js';

// A>B, D>C, C>A, B>E, E>D: all five preliminary teams finish 1–1.
const ALL_ONE_ONE = 0b01001;

function nineTeam(seed = 1) {
  return playPrelimsByBits(runningEvent(4, 5, seed), ALL_ONE_ONE);
}

const opener = (view, id) => view.matchById[id].slots.map((s) => s.teamId);
const dwOf = (view, id) => opener(view, id).find((t) => t.startsWith('dw'));
const prelimOf = (view, id) => opener(view, id).find((t) => t.startsWith('p'));

function win(s, matchId, winnerId) {
  return must(s, 'recordResult', { matchId, result: { kind: 'winner', winnerId } });
}

describe('conditional M8', () => {
  it('is set up only with nine teams, and the waiting team carries its loss', () => {
    const s = nineTeam();
    const view = deriveTournament(s);
    const w = s.bracket.waitingTeamId;
    assert.ok(w);
    assert.equal(view.teamById[w].losses, 1);
    assert.equal(view.teamById[w].status, 'waiting');
    assert.equal(view.matchById.M8.status, 'blocked');
  });

  it('waits for earlier unresolved upper matches before selecting a later loser', () => {
    let s = nineTeam(3);
    let view = deriveTournament(s);
    const m3Dw = dwOf(view, 'M3');
    s = win(s, 'M3', prelimOf(view, 'M3'));
    s = win(s, 'M4', prelimOf(view, 'M4'));
    view = deriveTournament(s);
    assert.equal(view.main.m8.waitingOn, 'M1');
    assert.equal(view.matchById.M10.status, 'blocked', 'loser of M3 may still be selected for M8');
    assert.match(view.matchById.M10.slots[0].label, /Round A — awaiting/);
    s = win(s, 'M1', dwOf(view, 'M1'));
    s = win(s, 'M2', dwOf(view, 'M2'));
    view = deriveTournament(s);
    checkInvariants(view);
    assert.equal(view.main.m8.from, 'M3', 'losers of M1/M2 had a carried loss, so M3 is first eligible');
    assert.deepEqual(view.matchById.M8.slots.map((x) => x.teamId), [s.bracket.waitingTeamId, m3Dw]);
    assert.match(view.matchById.M9.slots[0].label, /Round A — awaiting Winner M8/, 'round A waits for M8');
    s = win(s, 'M8', s.bracket.waitingTeamId);
    view = deriveTournament(s);
    checkInvariants(view);
    const m4Dw = view.matchById.M4.loserIds[0];
    assert.deepEqual(new Set(opener(view, 'M9')), new Set([s.bracket.waitingTeamId, m4Dw]),
      'only two round-A teams: re-paired into one match instead of two byes');
    assert.equal(view.matchById.M10.status, 'not-needed');
  });

  it('M8 winner inherits the lower position; M8 loser is eliminated (both directions)', () => {
    for (const waitingWins of [true, false]) {
      let s = nineTeam(5);
      let view = deriveTournament(s);
      const m1Dw = dwOf(view, 'M1');
      s = win(s, 'M1', prelimOf(view, 'M1'));
      view = deriveTournament(s);
      assert.equal(view.main.m8.from, 'M1');
      const w = s.bracket.waitingTeamId;
      s = win(s, 'M8', waitingWins ? w : m1Dw);
      ['M2', 'M3', 'M4'].forEach((id) => { s = win(s, id, dwOf(deriveTournament(s), id)); });
      view = deriveTournament(s);
      const loser = waitingWins ? m1Dw : w;
      const winner = waitingWins ? w : m1Dw;
      assert.equal(view.teamById[loser].status, 'eliminated');
      assert.equal(view.teamById[loser].eliminatedIn, 'M8');
      assert.equal(view.matchById.M9.slots[0].teamId, winner);
      assert.equal(view.teamById[winner].losses, 1);
    }
  });

  it('uses the loser of M5 when all four division winners win M1–M4', () => {
    let s = nineTeam(9);
    let view = deriveTournament(s);
    ['M1', 'M2', 'M3', 'M4'].forEach((id) => { s = win(s, id, dwOf(view, id)); });
    view = deriveTournament(s);
    assert.equal(view.main.m8.waitingOn, 'M5');
    const [a, b] = opener(view, 'M5');
    s = win(s, 'M5', a);
    view = deriveTournament(s);
    assert.equal(view.main.m8.from, 'M5');
    assert.equal(view.matchById.M8.slots[1].teamId, b);
    assert.match(view.matchById.M12.slots[1].label, /Round B — awaiting/);
    const [c, d] = opener(view, 'M6');
    s = win(s, 'M6', c);
    s = win(s, 'M8', s.bracket.waitingTeamId);
    view = deriveTournament(s);
    checkInvariants(view);
    assert.equal(view.matchById.M9.status, 'not-needed', 'every M1–M4 loser had a carried loss');
    assert.deepEqual(new Set(opener(view, 'M11')), new Set([s.bracket.waitingTeamId, d]),
      'M8 winner takes the M5 loser’s round-B place and is paired with the M6 loser');
  });

  it('happens only once and never without a waiting team', () => {
    let s = playPrelimsByBits(runningEvent(4, 5, 2), 0b00000);
    const view = deriveTournament(s);
    assert.equal(s.bracket.waitingTeamId, null);
    assert.equal(view.matchById.M8.status, 'unused');
    assert.equal(act(s, 'startMatch', { matchId: 'M8' }).ok, false);
    s = nineTeam(4);
    let v = deriveTournament(s);
    s = win(s, 'M1', prelimOf(v, 'M1'));
    v = deriveTournament(s);
    s = win(s, 'M8', s.bracket.waitingTeamId);
    assert.equal(act(s, 'recordResult', { matchId: 'M8', result: { kind: 'winner', winnerId: s.bracket.waitingTeamId } }).ok, false);
  });
});
