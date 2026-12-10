import React from 'react';
import { USAPL_VEGAS_MIN_WEEKS } from '../../data/usaplFargoRosterImport.js';

const DISCIPLINES = [
  { key: '8', label: '8-Ball', eligible: 'eightBall', core: 'coreEightBall' },
  { key: '10', label: '10-Ball', eligible: 'tenBall', core: 'coreTenBall' },
];

function qualifyingSessions(row, discipline) {
  return Object.entries(row.sessions)
    .filter(([, w]) => (w[discipline] || 0) >= USAPL_VEGAS_MIN_WEEKS)
    .map(([n, w]) => `S${n}: ${w[discipline]} wks`);
}

function eligibilityText(row) {
  return DISCIPLINES.filter((d) => row[d.eligible]).map((d) => (
    row[d.core]
      ? `${d.label} core (${row.sessions[row.latest]?.[d.key]} wks)`
      : `${d.label} (${qualifyingSessions(row, d.key).join(', ')})`
  )).join(' · ');
}

function bestText(row) {
  const best = { 8: 0, 10: 0 };
  Object.values(row.sessions).forEach((w) => {
    best[8] = Math.max(best[8], w['8'] || 0);
    best[10] = Math.max(best[10], w['10'] || 0);
  });
  return `best ${best[8]} / ${best[10]} wks (8 / 10-ball)`;
}

function Group({ title, tone, rows, describe, onRoster }) {
  if (!rows.length) return null;
  return (
    <div className={`usapl-fargo-group is-${tone}`}>
      <h4>{title} ({rows.length})</h4>
      <ul>
        {rows.map((r) => (
          <li key={r.name}>
            <span className="usapl-fargo-group-name">{r.name}</span>
            {onRoster?.(r.name) ? <span className="usapl-fargo-onroster" title="On tournament roster">✓</span> : null}
            <span className="usapl-meta"> {describe(r)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A team's players grouped as core / eligible / not eligible, in plain words. */
export default function UsaplAdminFargoTeamSummary({ rows, latest, onRoster }) {
  const withLatest = rows.map((r) => ({ ...r, latest }));
  const core = withLatest.filter((r) => r.coreEightBall || r.coreTenBall);
  const eligible = withLatest.filter((r) => r.qualifies && !r.coreEightBall && !r.coreTenBall);
  const short = withLatest.filter((r) => !r.qualifies);
  return (
    <div className="usapl-fargo-summary">
      <Group title="Core players" tone="core" rows={core} describe={eligibilityText} onRoster={onRoster} />
      <Group title="Eligible, not core" tone="ok" rows={eligible} describe={eligibilityText} onRoster={onRoster} />
      <Group title="Not eligible" tone="short" rows={short} describe={bestText} onRoster={onRoster} />
    </div>
  );
}
