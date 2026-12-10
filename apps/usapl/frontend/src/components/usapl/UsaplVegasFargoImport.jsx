import React, { useState } from 'react';
import { useFargoDivisionLookup } from '../../hooks/useFargoDivisionLookup.js';
import {
  USAPL_VEGAS_MIN_WEEKS,
  fargoLookupRoster,
  fargoLookupTeamNames,
  fargoRowsToPlayers,
  fargoTeamKey,
} from '../../data/usaplFargoRosterImport.js';
import UsaplFargoWeeksTable from './UsaplFargoWeeksTable.jsx';
import UsaplFargoDivisionPicker from './UsaplFargoDivisionPicker.jsx';

/** Admin-only: pre-fill a Vegas Cup roster from FargoRate weeks played. Nothing is saved here. */
export default function UsaplVegasFargoImport({ teamName, busy = false, hasPlayers = false, onApply }) {
  const fargo = useFargoDivisionLookup();
  const { lookup, lookUp } = fargo;
  const [fargoTeam, setFargoTeam] = useState('');
  const [latestSession, setLatestSession] = useState(true);
  const [includeUnder, setIncludeUnder] = useState(false);

  const runLookUp = async () => {
    const next = await lookUp();
    if (!next) return;
    const auto = fargoLookupTeamNames(next).find((name) => fargoTeamKey(name) === fargoTeamKey(teamName));
    setFargoTeam(auto || '');
  };

  const allRows = lookup && fargoTeam ? fargoLookupRoster(lookup, fargoTeam, { latestSession }) : [];
  const rows = includeUnder ? allRows : allRows.filter((r) => r.eightBall || r.tenBall);
  const hidden = allRows.length - rows.length;

  const apply = () => {
    if (!rows.length) return;
    if (hasPlayers && !window.confirm(`Replace the players in the form with ${rows.length} from FargoRate? Nothing is saved until you press Save roster.`)) return;
    onApply?.(fargoRowsToPlayers(rows));
  };

  return (
    <details className="usapl-fargo-import">
      <summary>Import from FargoRate</summary>
      <div className="usapl-fargo-import-body">
        <UsaplFargoDivisionPicker fargo={fargo} busy={busy} idPrefix="usapl-fargo" onLookUp={runLookUp} />

        {lookup ? (
          <>
            {lookup.failed.length ? (
              <p className="usapl-note">Could not load the {lookup.failed.map((r) => r.label).join(' & ')} report; those weeks are missing.</p>
            ) : null}
            <div className="usapl-fargo-import-row">
              <label htmlFor="usapl-fargo-team">FargoRate team</label>
              <select id="usapl-fargo-team" value={fargoTeam} onChange={(e) => setFargoTeam(e.target.value)}>
                <option value="">Choose the team…</option>
                {fargoLookupTeamNames(lookup).map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </div>
            {!fargoTeam ? (
              <p className="usapl-meta">No FargoRate team named “{teamName}” in this division. Pick it from the list.</p>
            ) : null}
            <label className="usapl-fargo-check">
              <input type="checkbox" checked={latestSession} onChange={(e) => setLatestSession(e.target.checked)} />
              <span>This is the most recent session (also mark {USAPL_VEGAS_MIN_WEEKS}+ week players as core)</span>
            </label>
            <label className="usapl-fargo-check">
              <input type="checkbox" checked={includeUnder} onChange={(e) => setIncludeUnder(e.target.checked)} />
              <span>Include players under {USAPL_VEGAS_MIN_WEEKS} weeks{hidden && !includeUnder ? ` (${hidden} hidden)` : ''}</span>
            </label>

            {fargoTeam ? (
              <>
                <UsaplFargoWeeksTable reports={lookup.reports} rows={rows} />
                <p className="usapl-meta">
                  Eligible is ticked at {USAPL_VEGAS_MIN_WEEKS}+ weeks in this division only. A player can also qualify
                  from an earlier session, so review the boxes before saving.
                </p>
                <div className="usapl-actions">
                  <button type="button" className="usapl-btn" disabled={busy || !rows.length} onClick={apply}>
                    Fill roster with {rows.length} player{rows.length === 1 ? '' : 's'}
                  </button>
                </div>
              </>
            ) : null}
          </>
        ) : null}
      </div>
    </details>
  );
}
