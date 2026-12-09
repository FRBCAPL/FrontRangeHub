import React, { useCallback, useEffect, useState } from 'react';
import { createEventState } from '../engine/vcEngine.js';
import { vegasCupStore } from '../hooks/vegasCupClient.js';

export default function VegasCupEventPicker({ year, onOpen }) {
  const [events, setEvents] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(`${year} FRUSAPL Vegas Cup`);
  const [rehearsal, setRehearsal] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setError('');
      setEvents(await vegasCupStore.listEvents(year));
    } catch (err) {
      setError(err.message || String(err));
    }
  }, [year]);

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
        {events.length ? (
          <ul className="vc-event-list">
            {events.map((ev) => (
              <li key={ev.id}>
                <button type="button" className="usapl-btn-secondary" onClick={() => onOpen(ev.id)}>
                  {ev.name}
                </button>
                <span className="vc-muted">
                  {ev.is_rehearsal ? 'Rehearsal · ' : ''}revision {ev.revision} · saved {new Date(ev.updated_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="vc-muted">No Vegas Cup events for {year} yet.</p>}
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
