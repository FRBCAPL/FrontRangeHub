import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand, createEventState, deriveTournament } from './vcEngine.js';
import { randomInt, seededRandom } from './vcRandom.js';
import { checkInvariants, makeTeams } from './vcTestKit.js';

const RUNS = Number(process.env.VC_FUZZ_RUNS || 4000);

function randomResult(match, rng) {
  const [a, b] = match.slots.map((s) => s.teamId);
  const r = rng();
  if (r < 0.06) return { kind: 'double-forfeit' };
  if (r < 0.16) return { kind: 'forfeit', forfeitTeamId: rng() < 0.5 ? a : b };
  if (match.phase === 'prelim') {
    const w = 3 + randomInt(4, rng);
    const l = randomInt(w, rng);
    return rng() < 0.5 ? { kind: 'score', scoreA: w, scoreB: l } : { kind: 'score', scoreA: l, scoreB: w };
  }
  return { kind: 'winner', winnerId: rng() < 0.5 ? a : b };
}

function runOne(seed, tally) {
  const rng = seededRandom(seed);
  let op = 0;
  let last = null;
  let s = createEventState({ eventId: `f${seed}`, year: 2026, now: 'n' });
  const send = (type, payload) => {
    op += 1;
    const cmd = { opId: `s${seed}-${op}`, type, payload };
    const res = applyCommand(s, cmd, { rng, now: 'n' });
    if (res.ok) { s = res.state; last = cmd; }
    return res;
  };
  const dw = randomInt(5, rng);
  const pre = 3 + randomInt(3, rng);
  assert.ok(send('setTeams', { teams: makeTeams(dw, pre) }).ok);
  assert.ok(send('drawPrelims', {}).ok);
  assert.ok(send('startTournament', {}).ok);
  for (let step = 0; step < 200; step += 1) {
    const view = deriveTournament(s);
    checkInvariants(view, `seed ${seed} step ${step}`);
    assert.ok(!view.issues.some((i) => i.type === 'mismatch'), `mismatch seed ${seed}`);
    const conflict = view.issues.find((i) => i.type === 'placement-conflict');
    if (conflict) { tally.conflicts += 1; send('resolvePlacement', { matchId: conflict.matchId, teamId: conflict.teamIds[randomInt(2, rng)] }); continue; }
    const unplaced = view.issues.find((i) => i.type === 'unplaced-team');
    if (unplaced) { send('withdrawTeam', { teamId: unplaced.teamIds[0], kind: 'disqualified' }); continue; }
    const stop = view.issues.find((i) => i.type === 'stop-match');
    if (stop) { assert.ok(send('unstartMatch', { matchId: stop.matchId }).ok); continue; }
    const ready = view.matches.filter((m) => m.status === 'ready' && !m.busyTeamIds.length);
    const live = view.matches.filter((m) => m.status === 'in-progress');
    if (!ready.length && !live.length) break;
    const r = rng();
    if (last && r < 0.05) {
      const before = s;
      const dup = applyCommand(s, last, { rng, now: 'n' });
      assert.ok(dup.duplicate && dup.state === before, 'duplicate must be a no-op');
      tally.duplicates += 1;
    } else if (r < 0.08) {
      const alive = view.teams.filter((t) => ['active', 'waiting'].includes(t.status));
      if (alive.length) { const res = send('withdrawTeam', { teamId: alive[randomInt(alive.length, rng)].id, kind: rng() < 0.5 ? 'withdrawn' : 'disqualified' }); if (res.ok) tally.withdrawals += 1; }
    } else if (r < 0.14) {
      const done = view.matches.filter((m) => m.status === 'complete' && !m.record.result.withdrawal);
      if (done.length) {
        const m = done[randomInt(done.length, rng)];
        const res = send('correctResult', { matchId: m.id, result: randomResult({ ...m, slots: m.record.teams.map((t) => ({ teamId: t })) }, rng) });
        if (res.ok) tally.corrections += 1; else tally.correctionsBlocked += 1;
      }
    } else if (r < 0.16 && live.length) {
      send('unstartMatch', { matchId: live[0].id });
    } else if (live.length && (rng() < 0.6 || !ready.length)) {
      const m = live[randomInt(live.length, rng)];
      assert.ok(send('recordResult', { matchId: m.id, result: randomResult(m, rng) }).ok);
    } else if (ready.length) {
      const m = ready[randomInt(ready.length, rng)];
      const res = rng() < 0.7
        ? send('startMatch', { matchId: m.id })
        : send('recordResult', { matchId: m.id, result: randomResult(m, rng) });
      assert.ok(res.ok, res.error);
    }
  }
  const end = deriveTournament(s);
  if (end.complete) {
    tally.complete += 1;
  } else {
    const key = end.issues.map((i) => i.type).sort().join('+') || 'unfinished';
    tally.unfinished[key] = (tally.unfinished[key] || 0) + 1;
    if (!tally.examples[key]) tally.examples[key] = { seed, issues: end.issues.map((i) => i.message) };
  }
}

describe('randomized command fuzzing', () => {
  it(`${RUNS} random tournaments keep every invariant`, () => {
    const tally = { complete: 0, unfinished: {}, examples: {}, conflicts: 0, duplicates: 0, withdrawals: 0, corrections: 0, correctionsBlocked: 0 };
    for (let seed = 1; seed <= RUNS; seed += 1) runOne(seed, tally);
    console.log('fuzz tally', JSON.stringify(tally, null, 1));
    const allowed = new Set(['too-few-teams']);
    Object.keys(tally.unfinished).forEach((k) => {
      assert.ok(k.split('+').every((t) => allowed.has(t)), `unexpected unfinished state ${k}: ${JSON.stringify(tally.examples[k])}`);
    });
  });
});
