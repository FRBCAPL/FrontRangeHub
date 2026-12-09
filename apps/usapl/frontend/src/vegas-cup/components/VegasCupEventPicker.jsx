import React, { useCallback, useEffect, useState } from 'react';
import { createEventState } from '../engine/vcEngine.js';
import { vegasCupStore } from '../hooks/vegasCupClient.js';
import { downloadBackup } from '../services/vcBackup.js';
import { clearLocal } from '../services/vegasCupLocal.js';
import VegasCupEventList from './VegasCupEventList.jsx';

export default function VegasCupEventPicker({ year, onOpen }) {
  const [events, setEvents] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(`${year} FRUSAPL Vegas Cup`);
  const [rehearsal, setRehearsal] = useState(false);
  const [archiveReady, setArchiveReady] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    try {
      setError('');
      const res = await vegasCupStore.listEventsDetailed(year);
      setEvents(res.events);
      setArchiveReady(res.archiveReady);
    } catch (err) {
      setError(err.message || String(err));
    }
  }, [year]);

  async function archive(ev, archived) {
    setBusyId(ev.id);
    try {
      await vegasCupStore.setArchived(ev.id, ev.revision, archived);
      setMessage(archived ? `"${ev.name}" archived. It no longer shows on the public page or TV board.` : `"${ev.name}" restored.`);
      await refresh();
    } catch (err) {
      setError(err.message || String(err));
    } finally {
      setBusyId('');
    }
  }

  async function remove(ev) {
    const warning = `Permanently remove "${ev.name}"? This cannot be undone. A backup file of the event downloads first for your records.`;
    if (ev.is_rehearsal) {
      if (!window.confirm(warning)) return;
    } else if ((window.prompt(`${warning}\n\nType DELETE to confirm.`) || '').trim().toUpperCase() !== 'DELETE') {
      return;
    }
    setBusyId(ev.id);
    try {
      downloadBackup(ev);
      await vegasCupStore.deleteEvent(ev.id);
      clearLocal(window.localStorage, ev.id);
      setMessage(`"${ev.name}" removed. Backup file downloaded.`);
      await refresh();
    } catch (err) {
      setError(err.message || String(err));
    } finally {
      setBusyId('');
    }
  }

  useEffect(() => { refresh(); }, [refresh]);

  async function create(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const label = rehearsal ? `REHEARSAL – ${name}` : name;
      const row = await vegasCupStore.createEvent({
        year, name: label, isRehearsal: rehearsal, state: createEventState({ eventId: 'pending', name: label, year, now: new Date().toISOString() }),
      });
      onOpen(row.id);
    } catch (err) {
      setError(err.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="vc-picker">
      {error ? <p className="usapl-error">{error}</p> : null}
      <section className="usapl-card vc-section">
        <h2>Open an event</h2>
        {message ? <p className="vc-message" role="status">{message}</p> : null}
        <VegasCupEventList events={events} year={year} busyId={busyId} archiveReady={archiveReady}
          onOpen={onOpen} onArchive={archive} onRemove={remove} />
      </section>
      <form className="usapl-card vc-section" onSubmit={create}>
        <h2>Create an event</h2>
        <label className="vc-field">
          Event name
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label className="vc-check">
          <input type="checkbox" checked={rehearsal} onChange={(e) => setRehearsal(e.target.checked)} />
          Rehearsal / practice event (kept separate from the real tournament)
        </label>
        <button type="submit" className="usapl-btn" disabled={busy}>{busy ? 'Creating…' : 'Create event'}</button>
      </form>
    </div>
  );
}
