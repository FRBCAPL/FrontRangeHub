import React from 'react';
import { USAPL_VEGAS_MIN_WEEKS } from '../../data/usaplFargoRosterImport.js';

const met = (weeks) => (weeks || 0) >= USAPL_VEGAS_MIN_WEEKS;

function Weeks({ value, okClass }) {
  if (value == null) return <td className="usapl-fargo-weeks is-none">—</td>;
  return <td className={`usapl-fargo-weeks${met(value) ? ` ${okClass}` : ''}`}>{value}</td>;
}

/**
 * What a saved session imported: every team with its players and weeks.
 * 8+ weeks is gold in the most recent session (core) and green in earlier ones (eligible).
 */
export default function UsaplAdminFargoSessionTeams({ session, isLatest = false }) {
  const teams = session?.teams || [];
  const okClass = isLatest ? 'is-ok' : 'is-past-ok';
  if (!teams.length) {
    return <p className="usapl-note">This session saved no teams. Check that its FargoRate divisions have standings, then Re-save.</p>;
  }
  return (
    <div className="usapl-fargo-teams">
      {teams.map((t) => (
        <article key={t.team} className="usapl-fargo-team">
          <header className="usapl-fargo-team-head">
            <h3>{t.team}</h3>
            <span className="usapl-fargo-status">{t.players.length} players</span>
          </header>
          <table className="usapl-fargo-table">
            <thead>
              <tr><th>Player</th><th>8-ball wks</th><th>10-ball wks</th></tr>
            </thead>
            <tbody>
              {t.players.map((p) => {
                const eligible = met(p.weeks?.['8']) || met(p.weeks?.['10']);
                return (
                  <tr key={p.name}>
                    <td className={eligible ? (isLatest ? 'usapl-fargo-name-core' : 'usapl-fargo-name-ok') : ''}>{p.name}</td>
                    <Weeks value={p.weeks?.['8']} okClass={okClass} />
                    <Weeks value={p.weeks?.['10']} okClass={okClass} />
                  </tr>
                );
              })}
            </tbody>
          </table>
        </article>
      ))}
    </div>
  );
}
