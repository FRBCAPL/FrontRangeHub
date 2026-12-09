import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createSyncController } from './vcSyncController.js';
import { compareLocal, readLocal } from './vegasCupLocal.js';
import { buildBackup, parseBackup } from './vcBackup.js';
import { createEventState } from '../engine/vcState.js';

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

/** Same rule as the SQL: update only when revision matches, then revision + 1. */
function fakeServer(initialState) {
  const row = { id: 'e1', revision: 0, state: initialState };
  let online = true;
  return {
    row,
    setOnline(v) { online = v; },
    async saveEvent(id, expected, state) {
      if (!online) return { ok: false, offline: true, error: 'Failed to fetch' };
      if (row.revision !== expected) return { ok: false, stale: true };
      row.revision += 1;
      row.state = state;
      return { ok: true, revision: row.revision };
    },
  };
}

function manualTimers() {
  const queue = [];
  return {
    setTimer: (fn) => { queue.push(fn); return queue.length; },
    clearTimer: () => {},
    runAll: async () => { while (queue.length) await queue.shift()(); },
  };
}

const tick = () => new Promise((r) => setImmediate(r));
const base = () => createEventState({ eventId: 'e1', year: 2026, now: 'n' });

describe('save controller', () => {
  it('saves each confirmed change and advances the revision', async () => {
    const server = fakeServer(base());
    const storage = memoryStorage();
    const c = createSyncController({ store: server, storage, eventId: 'e1', revision: 0, state: base() });
    const next = { ...base(), seq: 1 };
    c.apply(next);
    await tick();
    assert.equal(server.row.revision, 1);
    assert.equal(c.get().dirty, false);
    assert.equal(readLocal(storage, 'e1').dirty, false);
  });

  it('keeps unsaved changes locally while offline and saves them when back online', async () => {
    const server = fakeServer(base());
    const storage = memoryStorage();
    const timers = manualTimers();
    const c = createSyncController({ store: server, storage, eventId: 'e1', revision: 0, state: base(), ...timers });
    server.setOnline(false);
    c.apply({ ...base(), seq: 1 });
    c.apply({ ...base(), seq: 2 });
    await tick();
    assert.equal(c.get().offline, true);
    assert.equal(c.get().dirty, true);
    assert.equal(c.get().unsavedCount, 2);
    const local = readLocal(storage, 'e1');
    assert.equal(local.dirty, true);
    assert.equal(local.state.seq, 2);
    server.setOnline(true);
    await timers.runAll();
    await tick();
    assert.equal(server.row.state.seq, 2);
    assert.equal(c.get().dirty, false);
    assert.equal(c.get().unsavedCount, 0);
  });

  it('changes made during a save are saved right after; nothing is lost', async () => {
    const server = fakeServer(base());
    const c = createSyncController({ store: server, storage: memoryStorage(), eventId: 'e1', revision: 0, state: base() });
    c.apply({ ...base(), seq: 1 });
    c.apply({ ...base(), seq: 2 });
    c.apply({ ...base(), seq: 3 });
    for (let i = 0; i < 5; i += 1) await tick();
    assert.equal(server.row.state.seq, 3);
    assert.equal(c.get().dirty, false);
  });

  it('a second window cannot overwrite: stale save stops editing and keeps the local copy', async () => {
    const server = fakeServer(base());
    const storage = memoryStorage();
    const c = createSyncController({ store: server, storage, eventId: 'e1', revision: 0, state: base() });
    await server.saveEvent('e1', 0, { ...base(), seq: 99 });
    c.apply({ ...base(), seq: 1 });
    await tick();
    assert.equal(c.get().stale, true);
    assert.equal(server.row.state.seq, 99, 'other window’s save kept');
    assert.equal(c.apply({ ...base(), seq: 2 }), false, 'editing blocked until reload');
    assert.equal(compareLocal(server.row, readLocal(storage, 'e1')).kind, 'conflict');
  });

  it('a repeated save of the same revision is rejected as stale (duplicate submission)', async () => {
    const server = fakeServer(base());
    assert.ok((await server.saveEvent('e1', 0, base())).ok);
    assert.deepEqual(await server.saveEvent('e1', 0, base()), { ok: false, stale: true });
  });

  it('after a crash, unsaved local work built on the current revision is offered for restore', async () => {
    const server = fakeServer(base());
    const storage = memoryStorage();
    server.setOnline(false);
    const c = createSyncController({ store: server, storage, eventId: 'e1', revision: 0, state: base() });
    c.apply({ ...base(), seq: 5 });
    await tick();
    c.dispose();
    server.setOnline(true);
    const decision = compareLocal(server.row, readLocal(storage, 'e1'));
    assert.equal(decision.kind, 'local-newer');
    const reopened = createSyncController({ store: server, storage, eventId: 'e1', revision: server.row.revision, state: server.row.state });
    reopened.apply(decision.local.state);
    await tick();
    assert.equal(server.row.state.seq, 5);
    assert.equal(compareLocal(server.row, readLocal(storage, 'e1')).kind, 'server');
  });
});

describe('backup files', () => {
  it('round-trips and refuses other events or damaged files', () => {
    const state = base();
    const text = JSON.stringify(buildBackup({ eventId: 'e1', name: 'Cup', revision: 4, state }));
    const ok = parseBackup(text, 'e1');
    assert.ok(ok.backup);
    assert.equal(ok.summary.revision, 4);
    assert.match(parseBackup(text, 'other').error, /different/);
    assert.match(parseBackup('{oops', 'e1').error, /not a Vegas Cup backup/);
    const broken = JSON.stringify(buildBackup({ eventId: 'e1', name: 'Cup', revision: 4, state: { ...state, schema: 9 } }));
    assert.match(parseBackup(broken, 'e1').error, /version/);
  });
});
