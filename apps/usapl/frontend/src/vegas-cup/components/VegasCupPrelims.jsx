import React from 'react';
import VegasCupMatchCard from './VegasCupMatchCard.jsx';
import { teamNameOf } from '../vcDisplay.js';

export default function VegasCupPrelims({ view, onAction }) {
  const positions = Object.fromEntries(view.prelim.matches.flatMap((m) => m.positions.map((p, i) => [m.slots[i]?.teamId || m.record?.teams?.[i], p])));
  const waitingId = view.main?.m8?.used ? view.teams.find((t) => t.status === 'waiting')?.id : null;
  const rows = [...view.prelim.standings].sort((x, y) => (positions[x.teamId] || '').localeCompare(positions[y.teamId] || ''));
  return (
    <div className="vc-prelims">
      <section className="vc-section">
        <h2>Preliminary matches · 8-ball</h2>
        <div className="vc-grid">{view.prelim.matches.map((m) => <VegasCupMatchCard key={m.id} view={view} match={m} onAction={onAction} />)}</div>
      </section>
      <section className="usapl-card vc-section">
        <h2>Preliminary standings</h2>
        <table className="vc-table">
          <thead>
            <tr><th>Pos</th><th>Team</th><th>W</th><th>L</th><th>Points</th><th>Against</th><th>Diff</th><th>Winning margin</th><th>Status</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const t = view.teamById[r.teamId];
              return (
                <tr key={r.teamId}>
                  <td>{positions[r.teamId] || ''}</td>
                  <td>{teamNameOf(view, r.teamId)}{r.teamId === waitingId ? ' · waiting team' : ''}</td>
                  <td>{r.wins}</td>
                  <td>{r.losses}</td>
                  <td>{r.pointsFor}</td>
                  <td>{r.pointsAgainst}</td>
                  <td>{r.differential > 0 ? `+${r.differential}` : r.differential}</td>
                  <td>{r.winMargins.length ? r.winMargins.join(', ') : '—'}{r.forfeitWins ? ' (forfeit win = 0)' : ''}</td>
                  <td>{t?.status}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="vc-muted">Waiting team (nine-team field only): smallest winning margin, then lowest point differential, then lowest points scored, then random draw.</p>
      </section>
    </div>
  );
}
