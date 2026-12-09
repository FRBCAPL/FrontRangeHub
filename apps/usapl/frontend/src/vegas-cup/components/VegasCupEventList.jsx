import React from 'react';
import { deriveTournament } from '../engine/vcEngine.js';

const PHASES = { setup: 'Setup', prelims: 'Preliminaries', main: 'Main bracket', complete: 'Complete' };

export function eventPhase(row) {
  try { return deriveTournament(row.state).phase; } catch { return 'setup'; }
}

function EventRow({ ev, busy, archiveReady, onOpen, onArchive, onRemove }) {
  const phase = eventPhase(ev);
  const archived = Boolean(ev.archived_at);
  return (
    <li className={`vc-event-row${archived ? ' vc-event-row--archived' : ''}`}>
      <button type="button" className="usapl-btn-secondary" onClick={() => onOpen(ev.id)}>{ev.name}</button>
      <span className={`vc-phase vc-phase--${phase}`}>{PHASES[phase] || phase}</span>
      <span className="vc-muted">
        {ev.is_rehearsal ? 'Rehearsal · ' : ''}saved {new Date(ev.updated_at).toLocaleString()}
        {archived ? ` · archived ${new Date(ev.archived_at).toLocaleDateString()}` : ''}
      </span>
      <span className="vc-event-actions">
        {archiveReady ? (
          <button type="button" className="usapl-btn-secondary" disabled={busy} onClick={() => onArchive(ev, !archived)}>
            {archived ? 'Restore' : 'Archive'}
          </button>
        ) : null}
        <button type="button" className="usapl-btn-secondary vc-btn-danger" disabled={busy} onClick={() => onRemove(ev)}>Remove</button>
      </span>
    </li>
  );
}

/** Active events, then a folded archived list. */
export default function VegasCupEventList({ events, year, busyId, archiveReady, onOpen, onArchive, onRemove }) {
  const active = events.filter((e) => !e.archived_at);
  const archived = events.filter((e) => e.archived_at);
  const row = (ev) => (
    <EventRow key={ev.id} ev={ev} busy={busyId === ev.id} archiveReady={archiveReady}
      onOpen={onOpen} onArchive={onArchive} onRemove={onRemove} />
  );
  return (
    <>
      {active.length ? <ul className="vc-event-list">{active.map(row)}</ul> : <p className="vc-muted">No open Vegas Cup events for {year}.</p>}
      {archived.length ? (
        <details className="vc-archived">
          <summary>Archived ({archived.length})</summary>
          <ul className="vc-event-list">{archived.map(row)}</ul>
        </details>
      ) : null}
      {!archiveReady ? <p className="vc-muted">Archive is available after running supabase-migrations/usapl-vegas-cup-archive-2026-12.sql.</p> : null}
    </>
  );
}
