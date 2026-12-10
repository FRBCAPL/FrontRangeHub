import React from 'react';
import { USAPL_VEGAS_MIN_WEEKS } from '../../data/usaplFargoRosterImport.js';

function WeeksCell({ weeks }) {
  if (weeks == null) return <td className="usapl-fargo-weeks is-none">—</td>;
  const ok = weeks >= USAPL_VEGAS_MIN_WEEKS;
  return <td className={`usapl-fargo-weeks${ok ? ' is-ok' : ''}`}>{weeks}</td>;
}

/**
 * Players with weeks played per discipline report; 8+ weeks highlighted.
 * Optional `onRoster(name)` adds a green check for players already on the tournament roster.
 */
export default function UsaplFargoWeeksTable({ reports, rows, onRoster = null }) {
  if (!rows.length) return <p className="usapl-meta">No players with {USAPL_VEGAS_MIN_WEEKS}+ weeks.</p>;
  return (
    <table className="usapl-fargo-table">
      <thead>
        <tr>
          <th>Player</th>
          {reports.map((r) => <th key={r.id}>{r.label} wks</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const listed = onRoster ? onRoster(r.name) : false;
          return (
            <tr key={r.name}>
              <td>
                {r.name}
                {listed ? <span className="usapl-fargo-onroster" title="On tournament roster" aria-label="On tournament roster">✓</span> : null}
              </td>
              {reports.map((rep) => <WeeksCell key={rep.id} weeks={r.weeks[rep.discipline]} />)}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
