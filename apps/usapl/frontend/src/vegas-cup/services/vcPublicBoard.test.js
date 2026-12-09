import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createBoardNotifier, fetchPublicBoard, PUBLIC_BOARD_RPC, PUBLIC_BOARD_SQL_HINT, subscribeBoardChanges,
} from './vcPublicBoard.js';
import { createSyncController } from './vcSyncController.js';
import { deriveTournament } from '../engine/vcEngine.js';
import { playPrelimsByBits, runningEvent } from '../engine/vcTestKit.js';

/** Mimics the SQL function: strips history/appliedOps, returns NULL state when unchanged. */
function fakeClient(rows, calls = []) {
  return {
    async rpc(name, args) {
      calls.push({ name, args });
      const pick = args.p_event_id ? rows.find((r) => r.id === args.p_event_id)
        : rows.filter((r) => !r.is_rehearsal).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      if (!pick) return { data: [], error: null };
      const { history, appliedOps, ...rest } = pick.state;
      const same = pick.id === args.p_known_event && pick.revision === args.p_known_revision;
      return { data: [{ id: pick.id, name: pick.name, year: 2026, revision: pick.revision, updated_at: 'u', state: same ? null : rest }], error: null };
    },
  };
}

describe('public TV board', () => {
  const state = playPrelimsByBits(runningEvent(4, 5, 3), 0b10110);
  const rows = [
    { id: 'real', name: 'Vegas Cup', revision: 7, created_at: '2026-12-01', is_rehearsal: false, state },
    { id: 'rehearsal', name: 'Rehearsal', revision: 2, created_at: '2026-12-10', is_rehearsal: true, state },
  ];

  it('shows the same tournament without the change log', async () => {
    const { board } = await fetchPublicBoard(fakeClient(rows), { tenantId: 'frusapl', known: null });
    assert.deepEqual(board.state.history, []);
    const full = deriveTournament(state);
    const pub = deriveTournament(board.state);
    const shape = (v) => JSON.stringify({ phase: v.phase, matches: v.matches.map((m) => [m.id, m.status, m.slots, m.winnerId]), teams: v.teams });
    assert.equal(shape(pub), shape(full));
  });

  it('no id means the newest non-rehearsal event; an id can show a rehearsal', async () => {
    const calls = [];
    const latest = await fetchPublicBoard(fakeClient(rows, calls), { tenantId: 'frusapl', known: null });
    assert.equal(latest.board.id, 'real');
    assert.equal(calls[0].name, PUBLIC_BOARD_RPC);
    assert.equal(calls[0].args.p_event_id, null);
    const reh = await fetchPublicBoard(fakeClient(rows), { eventId: 'rehearsal', tenantId: 'frusapl', known: null });
    assert.equal(reh.board.id, 'rehearsal');
  });

  it('unchanged refresh keeps the same board object; a new revision replaces it', async () => {
    const { board } = await fetchPublicBoard(fakeClient(rows), { tenantId: 'frusapl', known: null });
    const again = await fetchPublicBoard(fakeClient(rows), { tenantId: 'frusapl', known: board });
    assert.equal(again.board, board);
    const bumped = [{ ...rows[0], revision: 8 }];
    const next = await fetchPublicBoard(fakeClient(bumped), { tenantId: 'frusapl', known: board });
    assert.notEqual(next.board, board);
    assert.equal(next.board.revision, 8);
  });

  it('a save notice reaches open boards; boards report when the live connection drops', () => {
    const topics = new Map();
    const client = {
      channel(topic) {
        const ch = {
          handlers: [],
          on(type, filter, fn) { ch.handlers.push({ type, event: filter.event, fn }); return ch; },
          subscribe(cb) { ch.status = cb; (topics.get(topic) || topics.set(topic, []).get(topic)).push(ch); cb?.('SUBSCRIBED'); return ch; },
          send(msg) { topics.get(topic).filter((c) => c !== ch).forEach((c) => c.handlers.filter((h) => h.event === msg.event).forEach((h) => h.fn(msg))); return Promise.resolve('ok'); },
        };
        return ch;
      },
      removeChannel(ch) { topics.forEach((list) => { const i = list.indexOf(ch); if (i >= 0) list.splice(i, 1); }); },
    };
    const live = [];
    let changes = 0;
    const stop = subscribeBoardChanges(client, 'frusapl', { onChange: () => { changes += 1; }, onLive: (v) => live.push(v) });
    const notifier = createBoardNotifier(client, 'frusapl');
    notifier.notify('real', 8);
    notifier.notify('real', 9);
    assert.equal(changes, 2);
    assert.deepEqual(live, [true]);
    [...topics.values()][0][0].status('CHANNEL_ERROR');
    assert.deepEqual(live, [true, false], 'connection loss reported so the board falls back to checking');
    stop();
    notifier.notify('real', 10);
    assert.equal(changes, 2, 'unsubscribed board gets nothing');
    notifier.close();
    const offline = [];
    subscribeBoardChanges(null, 'frusapl', { onChange() {}, onLive: (v) => offline.push(v) });
    assert.deepEqual(offline, [false]);
    createBoardNotifier(null, 'frusapl').notify('x', 1);
  });

  it('the director announces only confirmed saves', async () => {
    const saved = [];
    let fail = false;
    const store = { saveEvent: async (_id, rev) => (fail ? { ok: false, offline: true, error: 'down' } : { ok: true, revision: rev + 1 }) };
    const mem = new Map();
    const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
    const c = createSyncController({ store, storage, eventId: 'e', revision: 0, state, onSaved: (r) => saved.push(r), setTimer: () => 0, clearTimer: () => {} });
    c.apply({ ...state, seq: state.seq + 1 });
    await c.flush();
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(saved, [1]);
    fail = true;
    c.apply({ ...state, seq: state.seq + 2 });
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(saved, [1], 'failed save is not announced');
    c.dispose();
  });

  it('reports a missing migration plainly and an empty table as no event', async () => {
    const missing = { rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.usapl_vegas_cup_public_board' } }) };
    await assert.rejects(fetchPublicBoard(missing, { tenantId: 'frusapl', known: null }), { message: PUBLIC_BOARD_SQL_HINT });
    const none = await fetchPublicBoard(fakeClient([]), { tenantId: 'frusapl', known: null });
    assert.equal(none.board, null);
  });
});
