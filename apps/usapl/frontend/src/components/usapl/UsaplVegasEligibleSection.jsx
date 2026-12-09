import React, { useState } from 'react';
import { normalizeUsaplTeamKey } from '../../data/usaplVegasSeeds.js';
import { formatUsaplTeamName } from '../../services/usaplVegasEligibleTeams.js';
import UsaplVegasEligibleRow from './UsaplVegasEligibleRow.jsx';
import UsaplVegasSeedSection from './UsaplVegasSeedSection.jsx';

export default function UsaplVegasEligibleSection({
  canAdmin = false,
  winnerKeys = new Set(),
  teams = [],
  eligible,
  rosters,
  onOpenRoster,
}) {
  const [draft, setDraft] = useState('');
  const [localError, setLocalError] = useState('');

  const addTeam = async (event) => {
    event.preventDefault();
    setLocalError('');
    const name = formatUsaplTeamName(draft);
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
    <UsaplVegasSeedSection
      title="Eligible teams"
      count={teams.length}
      tone="green"
      hint="Did not win a division, but still eligible for Redemption and tournament play."
    >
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
        <p className="usapl-seed-empty">
          {canAdmin
            ? 'No eligible teams listed yet. Add one below.'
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
    </UsaplVegasSeedSection>
  );
}
