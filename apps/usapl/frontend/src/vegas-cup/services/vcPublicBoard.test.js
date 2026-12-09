import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fetchPublicBoard, PUBLIC_BOARD_RPC, PUBLIC_BOARD_SQL_HINT } from './vcPublicBoard.js';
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

  it('reports a missing migration plainly and an empty table as no event', async () => {
    const missing = { rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.usapl_vegas_cup_public_board' } }) };
    await assert.rejects(fetchPublicBoard(missing, { tenantId: 'frusapl', known: null }), { message: PUBLIC_BOARD_SQL_HINT });
    const none = await fetchPublicBoard(fakeClient([]), { tenantId: 'frusapl', known: null });
    assert.equal(none.board, null);
  });
});
