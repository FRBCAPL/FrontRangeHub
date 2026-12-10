import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeVegasEligibility, fargoSessionNumber, pairFargoSessions } from './usaplFargoSessions.js';

describe('FargoRate sessions', () => {
  it('pairs 8-ball and 10-ball divisions by session number, newest first', () => {
    const sessions = pairFargoSessions([
      { id: 'a', name: '13061 Wednesday 10 ball' },
      { id: 'c', name: '13063 Weds 10 Ball' },
      { id: 'd', name: '13861 Wednesday 8 Ball' },
      { id: 'f', name: '13863 - Weds 8 Ball' },
      { id: 'g', name: '2026 FRUSAPL Vegas Cup Tournament' },
    ]);
    assert.equal(fargoSessionNumber('13862 Weds. 8 Ball'), 2);
    assert.deepEqual(sessions.map((s) => [s.number, s.eight?.id, s.ten?.id]), [[3, 'f', 'c'], [1, 'd', 'a']]);
  });
});

describe('computeVegasEligibility', () => {
  const sessions = [
    {
      number: 1,
      teams: [
        { team: 'Team A', players: [{ name: 'Mover Mike', weeks: { 8: 10 } }, { name: 'Ann Old', weeks: { 8: 9, 10: 3 } }] },
      ],
    },
    {
      number: 3,
      teams: [
        { team: 'Team B', players: [{ name: 'Mover Mike', weeks: { 8: 5, 10: 9 } }, { name: 'Sub Sam', weeks: { 8: 2 } }] },
        { team: 'Team-A', players: [{ name: 'Ann Old', weeks: { 8: 8 } }] },
      ],
    },
  ];
  const result = computeVegasEligibility(sessions);
  const team = (name) => result.teams.find((t) => t.key === name.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const row = (t, name) => team(t).rows.find((r) => r.name === name);

  it('uses the most recent session for core', () => {
    assert.equal(result.latest, 3);
    assert.equal(row('Team A', 'Ann Old').coreEightBall, true);
    assert.equal(row('Team A', 'Ann Old').tenBall, false);
  });

  it('judges each team only on weeks played for that team', () => {
    const onA = row('Team A', 'Mover Mike');
    const onB = row('Team B', 'Mover Mike');
    assert.equal(onA.qualifies, true);
    assert.equal(onB.qualifies, true);
    assert.deepEqual([onA.eightBall, onA.tenBall, onA.coreEightBall, onA.coreTenBall], [true, false, false, false]);
    assert.deepEqual([onB.eightBall, onB.tenBall, onB.coreEightBall, onB.coreTenBall], [false, true, false, true]);
  });

  it('never adds weeks across sessions', () => {
    const split = computeVegasEligibility([
      { number: 1, teams: [{ team: 'C', players: [{ name: 'Half Hal', weeks: { 8: 5 } }] }] },
      { number: 2, teams: [{ team: 'C', players: [{ name: 'Half Hal', weeks: { 8: 5 } }] }] },
    ]);
    assert.equal(split.teams[0].rows[0].qualifies, false);
  });

  it('keeps short-timers visible but not qualifying, and merges renamed teams', () => {
    assert.equal(row('Team B', 'Sub Sam').qualifies, false);
    assert.equal(result.teams.length, 2);
    assert.equal(team('Team A').team, 'Team-A');
    assert.deepEqual(team('Team A').rows.find((r) => r.name === 'Ann Old').sessions, { 1: { 8: 9, 10: 3 }, 3: { 8: 8 } });
  });
});
