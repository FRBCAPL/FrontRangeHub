// Supabase persistence for Vegas Cup events. One row per event; every save is
// "UPDATE ... WHERE id = ? AND revision = <expected>", so a stale or repeated
// save changes nothing and is reported as stale.

export const VEGAS_CUP_TABLE = 'usapl_vegas_cup_events';
export const VEGAS_CUP_SQL_HINT =
  'Run supabase-migrations/usapl-vegas-cup-events-2026-12.sql in the Supabase SQL editor, then refresh.';

const SUMMARY_COLUMNS = 'id, year, name, is_rehearsal, revision, updated_at, created_at';
export const VEGAS_CUP_ARCHIVE_SQL_HINT =
  'Archiving needs supabase-migrations/usapl-vegas-cup-archive-2026-12.sql (run it in the Supabase SQL editor, then refresh).';

export function isMissingArchiveColumn(error) {
  return /archived_at/i.test(String(error?.message || error || ''));
}

export function isMissingTableError(error) {
  return /usapl_vegas_cup_events|could not find the table|schema cache/i.test(String(error?.message || error || ''));
}

export function isNetworkError(error) {
  const msg = String(error?.message || error || '');
  return /failed to fetch|network|load failed|timeout|ECONN|fetch failed/i.test(msg) || error?.name === 'TypeError';
}

function friendly(error) {
  if (isMissingTableError(error)) return new Error(VEGAS_CUP_SQL_HINT);
  return error instanceof Error ? error : new Error(String(error?.message || error));
}

export function createVegasCupStore(client, tenantId) {
  return {
    async listEvents(year) {
      const { data, error } = await client.from(VEGAS_CUP_TABLE).select(SUMMARY_COLUMNS)
        .eq('tenant_id', tenantId).eq('year', year).order('created_at', { ascending: false });
      if (error) throw friendly(error);
      return data || [];
    },

    /**
     * Events with their state (for phase labels) and archive flag. Resolves
     * { events, archiveReady } — archiveReady is false until the archive SQL is run.
     */
    async listEventsDetailed(year) {
      const query = (cols) => client.from(VEGAS_CUP_TABLE).select(cols)
        .eq('tenant_id', tenantId).eq('year', year).order('created_at', { ascending: false });
      let { data, error } = await query(`${SUMMARY_COLUMNS}, archived_at, state`);
      if (error && isMissingArchiveColumn(error)) {
        ({ data, error } = await query(`${SUMMARY_COLUMNS}, state`));
        if (error) throw friendly(error);
        return { events: (data || []).map((r) => ({ ...r, archived_at: null })), archiveReady: false };
      }
      if (error) throw friendly(error);
      return { events: data || [], archiveReady: true };
    },

    /** Archive or restore. Moves the revision forward, so an open director window must reload. */
    async setArchived(id, expectedRevision, archived) {
      const { data, error } = await client.from(VEGAS_CUP_TABLE)
        .update({ archived_at: archived ? new Date().toISOString() : null, revision: expectedRevision + 1 })
        .eq('id', id).eq('revision', expectedRevision)
        .select('revision');
      if (error) {
        if (isMissingArchiveColumn(error)) throw new Error(VEGAS_CUP_ARCHIVE_SQL_HINT);
        if (/stale-revision/i.test(error.message || '')) throw new Error('The event changed since this list loaded. Refresh and try again.');
        throw friendly(error);
      }
      if (!data || !data.length) throw new Error('The event changed since this list loaded. Refresh and try again.');
      return data[0].revision;
    },

    async createEvent({ year, name, isRehearsal, state }) {
      const { data, error } = await client.from(VEGAS_CUP_TABLE)
        .insert({ tenant_id: tenantId, year, name, is_rehearsal: Boolean(isRehearsal), state })
        .select('*').single();
      if (error) throw friendly(error);
      return data;
    },

    async loadEvent(id) {
      const { data, error } = await client.from(VEGAS_CUP_TABLE).select('*').eq('id', id).maybeSingle();
      if (error) throw friendly(error);
      return data;
    },

    /** Resolves { ok:true, revision } | { ok:false, stale:true } | { ok:false, offline:true, error }. */
    async saveEvent(id, expectedRevision, state) {
      try {
        const { data, error } = await client.from(VEGAS_CUP_TABLE)
          .update({ state, revision: expectedRevision + 1 })
          .eq('id', id).eq('revision', expectedRevision)
          .select('revision');
        if (error) {
          if (/stale-revision/i.test(error.message || '')) return { ok: false, stale: true };
          if (isNetworkError(error)) return { ok: false, offline: true, error: error.message };
          return { ok: false, error: friendly(error).message };
        }
        if (!data || !data.length) return { ok: false, stale: true };
        return { ok: true, revision: data[0].revision };
      } catch (err) {
        return { ok: false, offline: true, error: String(err?.message || err) };
      }
    },

    async deleteEvent(id) {
      const { error } = await client.from(VEGAS_CUP_TABLE).delete().eq('id', id);
      if (error) throw friendly(error);
    },
  };
}
