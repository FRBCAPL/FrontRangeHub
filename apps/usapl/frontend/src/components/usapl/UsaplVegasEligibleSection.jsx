import React, { useMemo, useState } from 'react';
import { normalizeUsaplTeamKey } from '../../data/usaplVegasSeeds.js';
import { capitalizeUsaplPersonName } from '../../services/usaplVegasRosters.js';
import UsaplVegasEligibleRow from './UsaplVegasEligibleRow.jsx';

function titleCaseTeam(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => capitalizeUsaplPersonName(part))
    .join(' ');
}

export default function UsaplVegasEligibleSection({
  canAdmin = false,
  winnerKeys = new Set(),
  eligible,
  rosters,
  onOpenRoster,
}) {
  const [draft, setDraft] = useState('');
  const [localError, setLocalError] = useState('');

  const teams = useMemo(
    () => (eligible.rows || []).filter((row) => !winnerKeys.has(row.teamKey)),
    [eligible.rows, winnerKeys]
  );

  const addTeam = async (event) => {
    event.preventDefault();
    setLocalError('');
    const name = titleCaseTeam(draft);
    if (!name) {
      setLocalError('Enter a team name.');
      return;
    }
    const key = normalizeUsaplTeamKey(name);
    if (winnerKeys.has(key)) {
      setLocalError('That team already appears as a division winner.');
      return;
    }
    if (eligible.byKey.has(key)) {
      setLocalError('That team is already on the eligible list.');
      return;
    }
    try {
      await eligible.addTeam(name);
      setDraft('');
    } catch (err) {
      setLocalError(err?.message || 'Could not add team.');
    }
  };

  if (!canAdmin && !teams.length && !eligible.loading) return null;

  return (
    <section className="usapl-vegas-eligible-section" aria-label="Eligible teams">
      <h3 className="usapl-seed-pending-title"><center>Eligible teams</center></h3>
      <p className="usapl-meta">
        <center>
          Non-division winners still eligible for Redemption / tournament play.
          {canAdmin ? ' Add a team, then post its tournament roster.' : ''}
        </center>
      </p>
      {canAdmin && eligible.tableMissing ? <p className="usapl-note">{eligible.error}</p> : null}
      {canAdmin && eligible.error && !eligible.tableMissing ? (
        <p className="usapl-note">{eligible.error}</p>
      ) : null}
      {teams.length ? (
        <ol className="usapl-seed-list">
          {teams.map((team) => (
            <UsaplVegasEligibleRow
              key={team.teamKey}
              team={team}
              canAdmin={canAdmin}
              busy={eligible.busyKey === team.teamKey || rosters.busyKey === team.teamKey}
              hasRoster={rosters.byKey.has(team.teamKey)}
              onOpenRoster={(row) => onOpenRoster?.({
                key: row.teamKey,
                name: row.teamName,
              })}
              onRemove={eligible.removeTeam}
            />
          ))}
        </ol>
      ) : (
        <p className="usapl-note">
          {canAdmin
            ? 'No eligible non-division-winner teams listed yet.'
            : 'Eligible teams will show here when posted.'}
        </p>
      )}
      {canAdmin ? (
        <form className="usapl-vegas-eligible-add" onSubmit={addTeam}>
          <label className="usapl-vegas-roster-field-title" htmlFor="vegas-eligible-team">
            Add eligible team
          </label>
          <div className="usapl-vegas-roster-field-row">
            <input
              id="vegas-eligible-team"
              type="text"
              value={draft}
              disabled={Boolean(eligible.busyKey)}
              placeholder="Team name"
              autoComplete="off"
              onChange={(event) => setDraft(event.target.value)}
            />
            <button
              type="submit"
              className="usapl-btn-secondary"
              disabled={Boolean(eligible.busyKey)}
            >
              Add
            </button>
          </div>
          {localError ? <p className="usapl-note">{localError}</p> : null}
        </form>
      ) : null}
    </section>
  );
}
