// Read-only access for the public TV board, via the
// usapl_vegas_cup_public_board function (anon may call it; it cannot touch the table).

export const PUBLIC_BOARD_RPC = 'usapl_vegas_cup_public_board';
export const PUBLIC_BOARD_SQL_HINT =
  'TV display is not enabled yet. Run supabase-migrations/usapl-vegas-cup-public-board-2026-12.sql in the Supabase SQL editor.';

const boardChannel = (tenantId) => `usapl-vegas-cup-board-${tenantId}`;
const CHANGED = 'changed';

/** Director side: announce each confirmed save so open boards refresh. */
export function createBoardNotifier(client, tenantId) {
  if (!client?.channel) return { notify() {}, close() {} };
  const channel = client.channel(boardChannel(tenantId)).subscribe();
  return {
    notify(eventId, revision) {
      Promise.resolve(channel.send({ type: 'broadcast', event: CHANGED, payload: { eventId, revision } })).catch(() => {});
    },
    close() {
      try { client.removeChannel(channel); } catch { /* ignore */ }
    },
  };
}

/** Board side: onChange on each announced save; onLive(true|false) as the connection comes and goes. */
export function subscribeBoardChanges(client, tenantId, { onChange, onLive }) {
  if (!client?.channel) { onLive(false); return () => {}; }
  const channel = client.channel(boardChannel(tenantId))
    .on('broadcast', { event: CHANGED }, () => onChange())
    .subscribe((status) => onLive(status === 'SUBSCRIBED'));
  return () => {
    try { client.removeChannel(channel); } catch { /* ignore */ }
  };
}

export function isMissingFunctionError(error) {
  return /usapl_vegas_cup_public_board|could not find the function|schema cache|PGRST202/i
    .test(`${error?.code || ''} ${error?.message || error || ''}`);
}

/**
 * One refresh. `known` is the board currently shown ({ id, revision, state } or null).
 * Resolves { board } with the newest board (the same object when nothing changed),
 * { board: null } when no event exists, or throws.
 */
export async function fetchPublicBoard(client, { eventId, tenantId, known }) {
  const { data, error } = await client.rpc(PUBLIC_BOARD_RPC, {
    p_event_id: eventId || null,
    p_known_event: known?.id || null,
    p_known_revision: known ? known.revision : -1,
    p_tenant: tenantId,
  });
  if (error) throw isMissingFunctionError(error) ? new Error(PUBLIC_BOARD_SQL_HINT) : new Error(error.message || String(error));
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return { board: null };
  if (!row.state) {
    if (known && known.id === row.id && known.revision === row.revision) return { board: known };
    throw new Error('Board changed during refresh; retrying.');
  }
  return {
    board: {
      id: row.id,
      name: row.name,
      year: row.year,
      revision: row.revision,
      updatedAt: row.updated_at,
      state: { ...row.state, history: [], appliedOps: [] },
    },
  };
}
