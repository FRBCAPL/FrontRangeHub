import React, { useEffect, useMemo, useState } from 'react';
import { PRELIM_SCHEDULES } from '../engine/vcTopology.js';
import { teamIdForName, useVegasCupFieldSources } from '../hooks/useVegasCupFieldSources.js';
import { OpeningRoundPreview } from './VegasCupDrawPreview.jsx';

function draftFrom(state, suggestions) {
  const rows = new Map();
  suggestions.forEach((t) => rows.set(t.id, { ...t, include: false }));
  state.teams.forEach((t) => rows.set(t.id, { ...(rows.get(t.id) || {}), ...t, include: true }));
  return [...rows.values()];
}

export default function VegasCupSetup({ state, view, dispatch, year }) {
  const sources = useVegasCupFieldSources(year);
  const [rows, setRows] = useState([]);
  const [manual, setManual] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!sources.loading) setRows(draftFrom(state, sources.teams));
  }, [sources.loading, sources.teams, state]);

  const included = rows.filter((r) => r.include);
  const dwCount = included.filter((r) => r.divisionWinner).length;
  const prelimCount = included.length - dwCount;
  const saved = useMemo(() => {
    const a = state.teams.map((t) => `${t.id}:${t.divisionWinner}`).sort().join('|');
    const b = included.map((t) => `${t.id}:${t.divisionWinner}`).sort().join('|');
    return a === b && state.teams.length > 0;
  }, [state.teams, included]);

  const update = (id, patch) => setRows((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const run = (type, payload) => {
    const res = dispatch(type, payload);
    setMessage(res.ok ? (res.text || 'Done.') : res.error);
  };

  function addManual(e) {
    e.preventDefault();
    const name = manual.trim();
    if (!name) return;
    const id = teamIdForName(name);
    if (rows.some((r) => r.id === id)) { setMessage(`"${name}" is already listed.`); return; }
    setRows((list) => [...list, { id, name, divisionWinner: false, source: 'manual', include: true }]);
    setManual('');
  }

  const positions = state.prelim?.positions;
  const schedule = positions ? PRELIM_SCHEDULES[Object.keys(positions).length] || [] : [];

  return (
    <div className="vc-setup">
      {sources.error ? <p className="usapl-error">Could not load some USAPL data ({sources.error}). You can still add teams manually.</p> : null}
      {message ? <p className="vc-message">{message}</p> : null}
      <section className="usapl-card vc-section">
        <h2>1. Participating teams</h2>
        <p className="vc-muted">Suggested from the division champions and the eligible-team list. You decide the final field.</p>
        {sources.loading ? <p>Loading USAPL teams…</p> : (
          <table className="vc-table">
            <thead><tr><th>Playing</th><th>Team</th><th>Division winner</th><th>Source</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={r.include ? '' : 'vc-row-off'}>
                  <td><input type="checkbox" checked={r.include} onChange={(e) => update(r.id, { include: e.target.checked })} aria-label={`Include ${r.name}`} /></td>
                  <td>{r.name}</td>
                  <td><input type="checkbox" checked={r.divisionWinner} onChange={(e) => update(r.id, { divisionWinner: e.target.checked })} aria-label={`${r.name} is a division winner`} /></td>
                  <td className="vc-muted">{r.source === 'division-winner' ? `Champion ${r.note || ''}` : r.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <form className="vc-inline" onSubmit={addManual}>
          <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Add a team manually" />
          <button type="submit" className="usapl-btn-secondary">Add team</button>
        </form>
        <p><strong>{included.length}</strong> teams · <strong>{dwCount}</strong> division winner(s) · <strong>{prelimCount}</strong> preliminary team(s)</p>
        <button type="button" className="usapl-btn" onClick={() => run('setTeams', { teams: included })}>
          {saved ? 'Field confirmed ✓ (confirm again after changes)' : 'Confirm field'}
        </button>
      </section>

      <section className="usapl-card vc-section">
        <h2>2. Preliminary draw</h2>
        <p className="vc-muted">Randomly assigns preliminary teams to positions A–{String.fromCharCode(64 + Math.max(prelimCount, 3))}. You can redraw until the tournament starts.</p>
        <button type="button" className="usapl-btn" disabled={!saved} onClick={() => run('drawPrelims')}>
          {positions ? 'Redraw' : 'Perform draw'}
        </button>
        {positions ? (
          <ul className="vc-draw">
            {schedule.map(([id, a, b]) => (
              <li key={id}><strong>{id}</strong> ({a} vs {b}): {view.teamById[positions[a]]?.name} vs {view.teamById[positions[b]]?.name} · 8-ball</li>
            ))}
          </ul>
        ) : null}
        {positions ? <OpeningRoundPreview view={view} /> : null}
        {positions && !view.dwDraw.length && view.teams.some((t) => t.divisionWinner) ? (
          <p className="vc-muted">Division winners will be placed when the preliminary round ends. Press Redraw to place them now.</p>
        ) : null}
      </section>

      <section className="usapl-card vc-section">
        <h2>3. Start</h2>
        <p className="vc-muted">Starting locks the field. Preliminary matches can then be started in any order.</p>
        <button type="button" className="usapl-btn" disabled={!saved || !positions} onClick={() => {
          if (window.confirm('Start the tournament? The field and draw will be locked.')) run('startTournament');
        }}>Start tournament</button>
      </section>
    </div>
  );
}
