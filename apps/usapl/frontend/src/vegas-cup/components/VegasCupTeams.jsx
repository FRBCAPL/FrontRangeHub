import React from 'react';
import { TEAM_STATUS_LABELS } from '../vcDisplay.js';

const ORDER = { qualified: 0, active: 1, waiting: 1, eliminated: 2, withdrawn: 3, disqualified: 3 };

export default function VegasCupTeams({ view, dispatch, setMessage }) {
  const teams = [...view.teams].sort((a, b) => (ORDER[a.status] - ORDER[b.status]) || a.name.localeCompare(b.name));
  function remove(team, kind) {
    const verb = kind === 'disqualified' ? 'Disqualify' : 'Withdraw';
    if (!window.confirm(`${verb} ${team.name}? A match in progress is awarded to the opponent; later matches become byes. This cannot be undone in the app.`)) return;
    const res = dispatch('withdrawTeam', { teamId: team.id, kind });
    setMessage(res.ok ? [res.text, ...(res.notes || [])].join(' ') : res.error);
  }
  const canRemove = (t) => view.started && ['active', 'waiting'].includes(t.status);
  return (
    <section className="usapl-card vc-section">
      <h2>Teams</h2>
      <table className="vc-table">
        <thead><tr><th>Team</th><th>Division winner</th><th>Losses</th><th>Status</th><th /></tr></thead>
        <tbody>
          {teams.map((t) => (
            <tr key={t.id} className={`vc-team-${t.status}`}>
              <td>{t.name}</td>
              <td>{t.divisionWinner ? 'Yes' : ''}</td>
              <td>{t.losses}</td>
              <td>{TEAM_STATUS_LABELS[t.status] || t.status}{t.eliminatedIn ? ` (${t.eliminatedIn})` : ''}</td>
              <td>
                {canRemove(t) ? (
                  <span className="vc-inline">
                    <button type="button" className="usapl-btn-secondary" onClick={() => remove(t, 'withdrawn')}>Withdraw</button>
                    <button type="button" className="usapl-btn-secondary" onClick={() => remove(t, 'disqualified')}>Disqualify</button>
                  </span>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
