import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createVegasCupStore, VEGAS_CUP_ARCHIVE_SQL_HINT } from './vegasCupStore.js';

/** Minimal PostgREST-style fake: one table, revision guard, optional missing archive column. */
function fakeClient({ rows, hasArchiveColumn = true }) {
  const missing = { message: 'column usapl_vegas_cup_events.archived_at does not exist' };
  return {
    from() {
      const q = { filters: [], cols: '', patch: null };
      const run = () => {
        const usesArchive = q.cols.includes('archived_at') || (q.patch && 'archived_at' in q.patch);
        if (usesArchive && !hasArchiveColumn) return { data: null, error: missing };
        let list = rows.filter((r) => q.filters.every(([k, v]) => r[k] === v));
        if (q.patch) {
          list.forEach((r) => Object.assign(r, q.patch));
          list = list.map((r) => ({ revision: r.revision }));
        }
        return { data: list, error: null };
      };
      Object.assign(q, {
        select(cols) { q.cols = cols || q.cols; return q; },
        update(patch) { q.patch = patch; return q; },
        eq(k, v) { q.filters.push([k, v]); return q; },
        order() { return q; },
        then(res, rej) { return Promise.resolve(run()).then(res, rej); },
      });
      return q;
    },
  };
}

const row = (id, extra = {}) => ({ id, tenant_id: 'frusapl', year: 2026, name: id, is_rehearsal: false, revision: 3, updated_at: 'u', created_at: 'c', state: {}, archived_at: null, ...extra });

describe('archive', () => {
  it('lists events and archives / restores with the revision guard', async () => {
    const rows = [row('a'), row('b')];
    const store = createVegasCupStore(fakeClient({ rows }), 'frusapl');
    const { events, archiveReady } = await store.listEventsDetailed(2026);
    assert.equal(events.length, 2);
    assert.equal(archiveReady, true);
    assert.equal(await store.setArchived('a', 3, true), 4);
    assert.ok(rows[0].archived_at);
    await assert.rejects(store.setArchived('a', 3, false), /changed since this list loaded/);
    assert.equal(await store.setArchived('a', 4, false), 5);
    assert.equal(rows[0].archived_at, null);
  });

  it('before the archive SQL is run the list still works and archive explains what to run', async () => {
    const rows = [row('a')];
    delete rows[0].archived_at;
    const store = createVegasCupStore(fakeClient({ rows, hasArchiveColumn: false }), 'frusapl');
    const { events, archiveReady } = await store.listEventsDetailed(2026);
    assert.equal(events.length, 1);
    assert.equal(archiveReady, false);
    await assert.rejects(store.setArchived('a', 3, true), { message: VEGAS_CUP_ARCHIVE_SQL_HINT });
  });
});
