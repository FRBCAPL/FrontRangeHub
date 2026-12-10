import React, { useMemo } from 'react';
import { postedRosterMatcher } from '../../data/usaplFargoRosterCompare.js';
import { USAPL_VEGAS_MIN_WEEKS } from '../../data/usaplFargoRosterImport.js';
import UsaplAdminFargoTeamSummary from './UsaplAdminFargoTeamSummary.jsx';

function Status({ eligible, core }) {
  if (core) return <td className="usapl-fargo-weeks is-ok">Core</td>;
  if (eligible) return <td className="usapl-fargo-weeks is-past-ok">Yes</td>;
  return <td className="usapl-fargo-weeks is-none">—</td>;
}

function SessionWeeks({ weeks, isLatest }) {
  if (!weeks) return <td className="usapl-fargo-weeks is-none">—</td>;
  const show = (d) => (weeks[d] == null ? '–' : weeks[d]);
  const ok = (weeks['8'] || 0) >= USAPL_VEGAS_MIN_WEEKS || (weeks['10'] || 0) >= USAPL_VEGAS_MIN_WEEKS;
  const okClass = isLatest ? ' is-ok' : ' is-past-ok';
  return <td className={`usapl-fargo-weeks${ok ? okClass : ''}`}>{show('8')} / {show('10')}</td>;
}

function nameClass(row) {
  if (row.coreEightBall || row.coreTenBall) return 'usapl-fargo-name-core';
  return row.qualifies ? 'usapl-fargo-name-ok' : '';
}

/** One team's computed Vegas Cup eligibility; ✓ = already on the tournament roster. */
export default function UsaplAdminFargoTeamCard({ team, numbers, latest, view = 'summary', busy = false, onSave, onViewRoster }) {
  const { fargoName, siteName, rows, existing } = team;
  const matcher = useMemo(() => postedRosterMatcher(existing?.players), [existing]);
  const onRoster = existing ? matcher : null;
  const eligible = rows.filter((r) => r.qualifies);
  const coreCount = rows.filter((r) => r.coreEightBall || r.coreTenBall).length;

  return (
    <article className={`usapl-fargo-team${siteName ? '' : ' is-unmatched'}`}>
      <header className="usapl-fargo-team-head">
        <h3>{siteName || fargoName}</h3>
        {siteName && siteName !== fargoName ? <span className="usapl-meta">FargoRate: {fargoName}</span> : null}
        <span className={`usapl-fargo-status${existing ? ' is-posted' : ''}`}>
          {!siteName ? 'Not on the Vegas Cup team list' : existing ? `Roster posted (${existing.players.length} players)` : 'No roster yet'}
        </span>
      </header>
      <p className="usapl-meta">
        {eligible.length} eligible · {coreCount} core · {rows.length - eligible.length} not eligible
      </p>
      {view === 'summary' ? (
        <UsaplAdminFargoTeamSummary rows={rows} latest={latest} onRoster={onRoster} />
      ) : (
      <table className="usapl-fargo-table">
        <thead>
          <tr>
            <th>Player</th>
            <th>8-Ball</th>
            <th>10-Ball</th>
            {numbers.map((n) => <th key={n} title="Weeks on this team: 8-ball / 10-ball">S{n}{n === latest ? '*' : ''} wks</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className={r.qualifies ? '' : 'is-short'}>
              <td className={nameClass(r)}>
                {r.name}
                {onRoster?.(r.name) ? <span className="usapl-fargo-onroster" title="On tournament roster">✓</span> : null}
              </td>
              <Status eligible={r.eightBall} core={r.coreEightBall} />
              <Status eligible={r.tenBall} core={r.coreTenBall} />
              {numbers.map((n) => <SessionWeeks key={n} weeks={r.sessions[n]} isLatest={n === latest} />)}
            </tr>
          ))}
        </tbody>
      </table>
      )}
      {siteName ? (
        <div className="usapl-actions">
          {existing ? (
            <button type="button" className="usapl-btn-secondary" onClick={() => onViewRoster?.(team)}>
              See tournament roster
            </button>
          ) : null}
          <button type="button" className="usapl-btn" disabled={busy || !eligible.length} onClick={() => onSave(team)}>
            {busy ? 'Saving…' : existing ? `Replace roster with the ${eligible.length} eligible` : `Save roster (${eligible.length} eligible)`}
          </button>
        </div>
      ) : (
        <p className="usapl-meta">Add this team on the Vegas Cup page (Eligible teams) first.</p>
      )}
    </article>
  );
}
