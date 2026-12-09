// Full-tournament rehearsals through the same path the director screen uses:
// engine command -> save controller -> server that stores JSON with revision protection.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand, createEventState, deriveTournament } from '../engine/vcEngine.js';
import { seededRandom } from '../engine/vcRandom.js';
import { checkInvariants } from '../engine/vcTestKit.js';
import { createSyncController } from './vcSyncController.js';
import { clearLocal, compareLocal, readLocal } from './vegasCupLocal.js';
import { buildBackup, parseBackup } from './vcBackup.js';

const RUNS = Number(process.env.VC_REHEARSAL_RUNS || 300);
const json = (v) => JSON.parse(JSON.stringify(v));
const tick = () => new Promise((r) => setImmediate(r));

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

function jsonServer(state) {
  const row = { id: 'e1', revision: 0, state: json(state) };
  let online = true;
  return {
    row,
    setOnline(v) { online = v; },
    async saveEvent(id, expected, next) {
      await tick();
      if (!online) return { ok: false, offline: true, error: 'Failed to fetch' };
      if (row.revision !== expected) return { ok: false, stale: true };
      row.revision += 1;
      row.state = json(next);
      return { ok: true, revision: row.revision };
    },
  };
}

function manualTimers() {
  const queue = [];
  return { setTimer: (fn) => { queue.push(fn); return queue.length; }, clearTimer: () => {}, queue };
}

/** One director laptop: opens the event like the page does and runs actions through the controller. */
function director(server, storage, seed) {
  const rng = seededRandom(seed * 7919 + 1);
  const timers = manualTimers();
  let op = 0;
  let c;
  const d = {
    open() {
      c?.dispose();
      c = createSyncController({ store: server, storage, eventId: 'e1', revision: server.row.revision, state: json(server.row.state), ...timers });
      return compareLocal(server.row, readLocal(storage, 'e1'));
    },
    get: () => c.get(),
    act(type, payload = {}) {
      if (c.get().stale) return { ok: false, stale: true };
      op += 1;
      const res = applyCommand(c.get().state, { opId: `s${seed}-${op}`, type, payload }, { rng, now: '2026-12-12T15:00:00.000Z' });
      if (res.ok && !res.duplicate) assert.ok(c.apply(res.state), 'controller accepted change');
      return res;
    },
    restore(state) { return c.apply(state); },
    async settle() {
      for (let i = 0; i < 40 && (c.get().saving || (c.get().dirty && !c.get().offline && !c.get().stale)); i += 1) await tick();
      while (timers.queue.length && !c.get().offline) await timers.queue.shift()();
      for (let i = 0; i < 10; i += 1) await tick();
    },
    async reconnect() {
      server.setOnline(true);
      while (timers.queue.length) await timers.queue.shift()();
      await d.settle();
    },
    view: () => deriveTournament(c.get().state),
    crash() { c.dispose(); },
  };
  d.open();
  return d;
}

function teamList(dw, prelim) {
  const out = [];
  for (let i = 1; i <= dw; i += 1) out.push({ id: `t-dw${i}`, name: `Division Champ ${i}`, divisionWinner: true });
  for (let i = 1; i <= prelim; i += 1) out.push({ id: `t-p${i}`, name: `Contender ${i}`, divisionWinner: false });
  return out;
}

function prelimScore(rand) {
  const loser = Math.floor(rand() * 9);
  return [loser + 1 + Math.floor(rand() * 6), loser];
}

async function rehearse(seed) {
  const rand = seededRandom(seed);
  const dw = seed % 5;
  const prelim = 3 + (Math.floor(seed / 5) % 3);
  const server = jsonServer(createEventState({ eventId: 'e1', name: `Rehearsal ${seed}`, year: 2026, now: 'n' }));
  const storage = memoryStorage();
  const lap = director(server, storage, seed);
  const log = { seed, dw, prelim, crashes: 0, staleRecoveries: 0, offlineStretches: 0, corrections: 0, blockedCorrections: 0, withdrawals: 0, forfeits: 0 };

  assert.ok(lap.act('setTeams', { teams: teamList(dw, prelim) }).ok);
  assert.ok(lap.act('drawPrelims').ok);
  assert.ok(lap.act('startTournament').ok);
  await lap.settle();

  let backup = null;
  let withdrew = false;
  let secondWindowDone = false;
  let outage = false;
  let expectStale = false;
  const accepted = (res) => res.ok || res.stale;
  for (let step = 0; step < 300; step += 1) {
    await lap.settle();
    if (lap.get().stale) {
      assert.ok(expectStale, `seed ${seed}: stale without a second window`);
      expectStale = false;
      const decision = lap.open();
      assert.ok(['conflict', 'server'].includes(decision.kind), `seed ${seed}: ${decision.kind} after stale`);
      clearLocal(storage, 'e1');
      log.staleRecoveries += 1;
      continue;
    }
    const view = lap.view();
    checkInvariants(view, `seed ${seed} step ${step}`);
    if (view.complete) {
      if (!outage) break;
      outage = false;
      await lap.reconnect();
      continue;
    }
    if (view.issues.some((i) => i.type === 'too-few-teams' || i.type === 'stalled')) { log.flaggedStall = true; break; }
    const placement = view.issues.find((i) => i.type === 'placement-conflict');
    if (placement) { assert.ok(accepted(lap.act('resolvePlacement', { matchId: placement.matchId, teamId: placement.teamIds[0] }))); continue; }
    const unplaced = view.issues.find((i) => i.type === 'unplaced-team');
    if (unplaced) { assert.ok(accepted(lap.act('withdrawTeam', { teamId: unplaced.teamIds[0], kind: 'disqualified' }))); continue; }
    const stop = view.issues.find((i) => i.type === 'stop-match');
    if (stop) { assert.ok(accepted(lap.act('unstartMatch', { matchId: stop.matchId }))); continue; }
    if (!backup && view.phase === 'main') backup = buildBackup({ eventId: 'e1', name: 'Rehearsal', revision: lap.get().revision, state: lap.get().state });

    // Disruptions, each at most occasionally.
    const roll = rand();
    if (roll < 0.04 && !outage) { server.setOnline(false); outage = true; log.offlineStretches += 1; }
    else if (roll < 0.2 && outage) {
      outage = false;
      if (rand() < 0.5) {
        lap.crash();
        server.setOnline(true);
        const decision = lap.open();
        log.crashes += 1;
        if (decision.kind === 'local-newer') assert.ok(lap.restore(decision.local.state));
        else assert.equal(decision.kind, 'server', `seed ${seed}: unexpected ${decision.kind}`);
      }
      await lap.reconnect();
    } else if (roll < 0.1 && !outage && !secondWindowDone && !lap.get().dirty) {
      secondWindowDone = true;
      const other = director(server, memoryStorage(), seed + 100000);
      const r = other.view().matches.find((m) => m.status === 'in-progress');
      if (r) {
        assert.ok(other.act('unstartMatch', { matchId: r.id }).ok);
        await other.settle();
        assert.equal(server.row.revision, other.get().revision, 'second window saved');
        expectStale = true;
      }
    }

    const current = lap.view();
    // Rolling starts: keep up to three matches going.
    for (const m of current.matches.filter((x) => x.status === 'ready' && !x.busyTeamIds.length)) {
      if (lap.view().matches.filter((x) => x.status === 'in-progress').length >= 3) break;
      const fresh = lap.view().matchById[m.id];
      if (fresh.status === 'ready' && !fresh.busyTeamIds.length) assert.ok(accepted(lap.act('startMatch', { matchId: m.id })));
    }

    if (!withdrew && rand() < 0.02) {
      const active = lap.view().teams.filter((t) => ['active', 'waiting'].includes(t.status));
      const t = active[Math.floor(rand() * active.length)];
      if (t) {
        const res = lap.act('withdrawTeam', { teamId: t.id, kind: rand() < 0.5 ? 'withdrawn' : 'disqualified' });
        if (res.ok) { withdrew = true; log.withdrawals += 1; }
      }
      continue;
    }

    const live = lap.view().matches.filter((m) => m.status === 'in-progress');
    if (!live.length) {
      if (!lap.view().matches.some((m) => m.status === 'ready')) { log.flaggedStall = true; break; }
      continue;
    }
    const m = live[Math.floor(rand() * live.length)];
    const [a, b] = m.record.teams;
    const firstWins = rand() < 0.5;
    let result;
    if (rand() < 0.05) { result = { kind: 'forfeit', forfeitTeamId: firstWins ? b : a }; log.forfeits += 1; }
    else if (m.phase === 'prelim') {
      const [w, l] = prelimScore(rand);
      result = { kind: 'score', scoreA: firstWins ? w : l, scoreB: firstWins ? l : w };
    } else result = { kind: 'winner', winnerId: firstWins ? a : b };
    const rec = lap.act('recordResult', { matchId: m.id, result });
    assert.ok(accepted(rec), `seed ${seed}: ${m.id} ${rec.error}`);
    if (rec.stale) continue;

    if (rand() < 0.08 && result.kind !== 'forfeit') {
      const flipped = m.phase === 'prelim'
        ? { kind: 'score', scoreA: result.scoreB, scoreB: result.scoreA }
        : { kind: 'winner', winnerId: firstWins ? b : a };
      const cor = lap.act('correctResult', { matchId: m.id, result: flipped });
      if (cor.ok) log.corrections += 1;
      else if (!cor.stale) { assert.ok(cor.error, 'blocked corrections explain why'); log.blockedCorrections += 1; }
    } else if (rand() < 0.05) {
      // Director tries to fix an older result; allowed only if nothing affected has started.
      const done = lap.view().matches.filter((x) => x.status === 'complete' && ['winner', 'score'].includes(x.record.result.kind));
      const old = done[Math.floor(rand() * done.length)];
      if (old) {
        const r0 = old.record.result;
        const flipped = r0.kind === 'score'
          ? { kind: 'score', scoreA: r0.scoreB, scoreB: r0.scoreA }
          : { kind: 'winner', winnerId: old.record.teams.find((id) => id !== r0.winnerId) };
        const cor = lap.act('correctResult', { matchId: old.id, result: flipped });
        if (cor.ok) log.corrections += 1;
        else if (!cor.stale) { assert.ok(cor.error); log.blockedCorrections += 1; }
      }
    }
  }

  await lap.reconnect();
  const final = lap.get();
  assert.equal(final.dirty, false, `seed ${seed}: unsaved changes at the end`);
  assert.equal(final.stale, false);
  assert.deepEqual(server.row.state, json(final.state), `seed ${seed}: server copy differs from director screen`);
  const fromServer = deriveTournament(server.row.state);
  const onScreen = deriveTournament(final.state);
  assert.deepEqual(fromServer.qualifierIds, onScreen.qualifierIds);
  assert.deepEqual(fromServer.teams.map((t) => [t.id, t.status, t.losses]), onScreen.teams.map((t) => [t.id, t.status, t.losses]));
  if (!log.flaggedStall) {
    assert.ok(fromServer.complete, `seed ${seed}: tournament did not finish`);
    assert.equal(fromServer.qualifierIds.length, 2);
  }
  log.complete = fromServer.complete;
  log.backup = backup;
  log.server = server;
  log.lap = lap;
  return log;
}

describe('full tournament rehearsals with saving, outages, crashes and a second window', () => {
  it(`${RUNS} complete rehearsals finish with the server copy matching the screen`, async () => {
    const totals = { runs: 0, complete: 0, flagged: 0, crashes: 0, staleRecoveries: 0, offlineStretches: 0, corrections: 0, blockedCorrections: 0, withdrawals: 0, forfeits: 0 };
    for (let seed = 1; seed <= RUNS; seed += 1) {
      const r = await rehearse(seed);
      totals.runs += 1;
      if (r.complete) totals.complete += 1; else totals.flagged += 1;
      for (const k of ['crashes', 'staleRecoveries', 'offlineStretches', 'corrections', 'blockedCorrections', 'withdrawals', 'forfeits']) totals[k] += r[k];
    }
    console.log(`rehearsal totals ${JSON.stringify(totals)}`);
    assert.equal(totals.runs, RUNS);
    assert.ok(totals.crashes > 0 && totals.staleRecoveries > 0 && totals.offlineStretches > 0, 'disruptions were exercised');
  });

  it('a nine-team event can be rolled back to the after-preliminaries backup and replayed', async () => {
    const r = await rehearse(14);
    assert.equal(r.dw + r.prelim, 9);
    assert.ok(r.backup, 'backup taken after preliminaries');
    const parsed = parseBackup(JSON.stringify(r.backup), 'e1');
    assert.ok(parsed.backup, parsed.error);
    const before = r.server.row.revision;
    assert.ok(r.lap.restore(parsed.backup.state));
    await r.lap.settle();
    assert.equal(r.server.row.revision, before + 1, 'restore saved as a new revision');
    const restored = deriveTournament(r.server.row.state);
    assert.equal(restored.phase, 'main');
    assert.equal(restored.matches.filter((m) => m.phase !== 'prelim' && m.status === 'complete').length, 0);
    assert.equal(restored.prelim.matches.every((m) => m.status === 'complete' || m.status === 'not-needed'), true);
  });
});
