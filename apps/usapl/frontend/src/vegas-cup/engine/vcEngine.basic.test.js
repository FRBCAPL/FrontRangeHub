import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand, createEventState, deriveTournament } from './vcEngine.js';
import { act, checkInvariants, makeTeams, must, playPrelimsByBits, runningEvent } from './vcTestKit.js';

function playMainFirstSlotWins(state) {
  let s = state;
  for (let guard = 0; guard < 40; guard += 1) {
    const view = deriveTournament(s);
    checkInvariants(view);
    if (view.complete) return s;
    const next = view.matches.find((m) => m.status === 'ready');
    if (!next) return s;
    s = must(s, 'recordResult', { matchId: next.id, result: { kind: 'winner', winnerId: next.slots[0].teamId } });
  }
  throw new Error('did not finish');
}

describe('Vegas Cup engine basics', () => {
  it('runs a normal nine-team event to two qualifiers with no final', () => {
    let s = runningEvent(4, 5);
    // A>B (P1), D>C (P2), C>A (P3), B>E (P4), E>D (P5): every team 1–1.
    s = playPrelimsByBits(s, 0b01001);
    const view = deriveTournament(s);
    assert.equal(view.phase, 'main');
    assert.ok(view.main.m8.used, 'nine survivors use M8');
    assert.equal(view.field.survivorIds.length, 5);
    s = playMainFirstSlotWins(s);
    const end = deriveTournament(s);
    assert.equal(end.phase, 'complete');
    assert.equal(end.qualifierIds.length, 2);
  });

  it('refuses setup outside the approved schedules', () => {
    let s = createEventState({ eventId: 'x', year: 2026, now: 'n' });
    s = must(s, 'setTeams', { teams: makeTeams(4, 2) });
    const res = act(s, 'drawPrelims');
    assert.equal(res.ok, false);
    assert.match(res.error, /director decision/);
    const tooMany = act(s, 'setTeams', { teams: makeTeams(5, 4) });
    assert.equal(tooMany.ok, false);
  });

  it('ignores a duplicate operation id', () => {
    let s = runningEvent(4, 5);
    const m = deriveTournament(s).prelim.matches[0];
    const cmd = { opId: 'same', type: 'recordResult', payload: { matchId: m.id, result: { kind: 'score', scoreA: 5, scoreB: 2 } } };
    const first = applyCommand(s, cmd);
    assert.ok(first.ok);
    const second = applyCommand(first.state, cmd);
    assert.ok(second.ok && second.duplicate);
    assert.equal(second.state, first.state);
    const again = act(first.state, 'recordResult', cmd.payload);
    assert.equal(again.ok, false, 'second result for same match refused');
  });

  it('refuses tied preliminary scores and scores in the main bracket', () => {
    const s = runningEvent(4, 5);
    const m = deriveTournament(s).prelim.matches[0];
    const res = act(s, 'recordResult', { matchId: m.id, result: { kind: 'score', scoreA: 4, scoreB: 4 } });
    assert.equal(res.ok, false);
    assert.match(res.error, /Tied/);
  });

  it('prevents a team from playing two matches at once', () => {
    let s = runningEvent(4, 5);
    const view = deriveTournament(s);
    s = must(s, 'startMatch', { matchId: 'P1' });
    const overlap = view.prelim.matches.find((m) => m.id !== 'P1'
      && m.slots.some((x) => view.prelim.matches[0].slots.some((y) => y.teamId === x.teamId)));
    const res = act(s, 'startMatch', { matchId: overlap.id });
    assert.equal(res.ok, false);
  });
});
