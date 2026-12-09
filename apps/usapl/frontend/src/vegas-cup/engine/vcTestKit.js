// Shared helpers for Vegas Cup engine tests (not imported by the app).
import assert from 'node:assert/strict';
import { applyCommand, createEventState, deriveTournament } from './vcEngine.js';
import { seededRandom } from './vcRandom.js';

let opCounter = 0;

export function makeTeams(dwCount, prelimCount) {
  const teams = [];
  for (let i = 0; i < dwCount; i += 1) teams.push({ id: `dw${i + 1}`, name: `Winner ${i + 1}`, divisionWinner: true });
  for (let i = 0; i < prelimCount; i += 1) teams.push({ id: `p${i + 1}`, name: `Team ${i + 1}`, divisionWinner: false });
  return teams;
}

export function act(state, type, payload = {}, rng = seededRandom(7)) {
  opCounter += 1;
  return applyCommand(state, { opId: `op-${opCounter}`, type, payload }, { rng, now: '2026-12-12T12:00:00.000Z' });
}

export function must(state, type, payload, rng) {
  const res = act(state, type, payload, rng);
  assert.ok(res.ok, `${type} ${JSON.stringify(payload)} failed: ${res.error}`);
  return res.state;
}

export function runningEvent(dwCount, prelimCount, seed = 1) {
  const rng = seededRandom(seed);
  let s = createEventState({ eventId: 'test', year: 2026, now: '2026-12-12T00:00:00.000Z' });
  s = must(s, 'setTeams', { teams: makeTeams(dwCount, prelimCount) }, rng);
  s = must(s, 'drawPrelims', {}, rng);
  return must(s, 'startTournament', {}, rng);
}

/** bit 1 => first-listed team wins. Scores vary by match index so tiebreak paths differ. */
export function playPrelimsByBits(state, bits, { scores, rng = seededRandom(3) } = {}) {
  let s = state;
  const view = deriveTournament(s);
  view.prelim.matches.forEach((m, i) => {
    if (deriveTournament(s).complete) return;
    const firstWins = (bits >> i) & 1;
    const [w, l] = scores ? scores(i) : [5, 3];
    s = must(s, 'recordResult', {
      matchId: m.id,
      result: { kind: 'score', scoreA: firstWins ? w : l, scoreB: firstWins ? l : w },
    }, rng);
  });
  return s;
}

/** Structural invariants that must hold in every reachable state. */
export function checkInvariants(view, label = '') {
  const where = label ? ` [${label}]` : '';
  const inProgress = view.matches.filter((m) => m.status === 'in-progress');
  const busy = inProgress.flatMap((m) => m.record.teams);
  assert.equal(new Set(busy).size, busy.length, `team in two in-progress matches${where}`);
  view.matches.forEach((m) => {
    if (m.status !== 'ready') return;
    const ids = m.slots.map((s) => s.teamId);
    assert.equal(ids.length, 2, `ready match without two teams${where}`);
    assert.notEqual(ids[0], ids[1], `team plays itself in ${m.id}${where}`);
    ids.forEach((id) => {
      const t = view.teamById[id];
      assert.ok(t.losses < 2, `eliminated team ${id} in ready ${m.id}${where}`);
      assert.ok(t.status !== 'withdrawn' && t.status !== 'disqualified', `removed team in ${m.id}${where}`);
    });
  });
  view.teams.forEach((t) => {
    if (t.status === 'eliminated') assert.ok(t.losses >= 2, `eliminated with ${t.losses} loss${where}`);
    if (t.status === 'active' || t.status === 'qualified' || t.status === 'waiting') {
      assert.ok(t.losses <= 1, `${t.id} active with ${t.losses} losses${where}`);
    }
  });
  const q = view.qualifierIds;
  assert.ok(q.length === 0 || q.length === 2, `qualifier count ${q.length}${where}`);
  assert.equal(new Set(q).size, q.length, `duplicate qualifier${where}`);
  if (view.complete) {
    q.forEach((id) => assert.ok(view.teamById[id].losses <= 1, `qualifier with 2 losses${where}`));
    assert.ok(!view.matches.some((m) => m.status === 'ready'), `ready match after completion${where}`);
  }
}

export function readyMatches(view) {
  return view.matches.filter((m) => m.status === 'ready' && !m.busyTeamIds.length);
}
