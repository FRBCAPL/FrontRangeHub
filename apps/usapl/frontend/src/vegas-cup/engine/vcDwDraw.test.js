import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createEventState, deriveTournament } from './vcEngine.js';
import { seededRandom } from './vcRandom.js';
import { act, makeTeams, must, playPrelimsByBits, runningEvent } from './vcTestKit.js';

const seatOf = (view, teamId) => {
  for (const id of ['M1', 'M2', 'M3', 'M4']) {
    const i = view.matchById[id]?.slots.findIndex((s) => s.kind === 'team' && s.teamId === teamId);
    if (i >= 0) return `${id}:${i}`;
  }
  return null;
};

describe('division winners are placed at the draw', () => {
  it('drawn round-1 matches hold after any preliminary results (all field sizes)', () => {
    let checked = 0;
    for (let dw = 0; dw <= 4; dw += 1) {
      for (let prelim = 3; prelim <= 5; prelim += 1) {
        for (let seed = 1; seed <= 12; seed += 1) {
          const s0 = runningEvent(dw, prelim, seed);
          const v0 = deriveTournament(s0);
          assert.equal(v0.dwDraw.length, dw, 'every division winner drawn');
          assert.equal(new Set(v0.dwDraw.map((d) => d.matchId)).size, dw, 'one per opening match');
          for (let bits = 0; bits < 32; bits += 1) {
            const s = playPrelimsByBits(s0, bits, { rng: seededRandom(seed * 31 + bits) });
            const v = deriveTournament(s);
            if (!v.main) continue;
            v0.dwDraw.forEach((d) => {
              assert.equal(seatOf(v, d.teamId), `${d.matchId}:0`, `dw${dw} p${prelim} seed${seed} bits${bits}: ${d.teamId}`);
            });
            checked += 1;
          }
        }
      }
    }
    assert.ok(checked > 1000, `checked ${checked} brackets`);
  });

  it('a division winner withdrawing before the bracket keeps everyone else in place', () => {
    const s0 = runningEvent(4, 5, 9);
    const v0 = deriveTournament(s0);
    const gone = v0.dwDraw[1];
    let s = must(s0, 'withdrawTeam', { teamId: gone.teamId, kind: 'withdrawn' });
    s = playPrelimsByBits(s, 0b01011);
    const v = deriveTournament(s);
    assert.ok(v.main, 'bracket built');
    v0.dwDraw.filter((d) => d !== gone).forEach((d) => assert.equal(seatOf(v, d.teamId), `${d.matchId}:0`));
    assert.equal(seatOf(v, gone.teamId), null);
  });

  it('redraw re-draws; changing the field clears the draw', () => {
    let s = createEventState({ eventId: 'e', year: 2026, now: 'n' });
    s = must(s, 'setTeams', { teams: makeTeams(3, 5) });
    s = must(s, 'drawPrelims', {}, seededRandom(1));
    const first = JSON.stringify(s.prelim.dwSlots);
    const res = act(s, 'drawPrelims', {}, seededRandom(2));
    assert.ok(res.ok);
    assert.notEqual(JSON.stringify(res.state.prelim.dwSlots), first);
    assert.match(res.text, /Division winners — M\d: Winner/);
    s = must(res.state, 'setTeams', { teams: makeTeams(2, 5) });
    assert.equal(deriveTournament(s).dwDraw.length, 0);
  });

  it('events drawn before this change (no stored placement) still build a bracket', () => {
    const s0 = runningEvent(4, 5, 4);
    const legacy = { ...s0, prelim: { positions: s0.prelim.positions, drawnAt: s0.prelim.drawnAt } };
    const v = deriveTournament(playPrelimsByBits(legacy, 0b10101));
    assert.ok(v.main);
    assert.equal(v.dwDraw.length, 0);
    const dwSeats = ['dw1', 'dw2', 'dw3', 'dw4'].map((id) => seatOf(v, id));
    assert.ok(dwSeats.every((x) => x && x.endsWith(':0')), 'division winners still one per opening match');
  });
});
