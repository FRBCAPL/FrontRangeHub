import React from 'react';

export default function UsaplVegasEligibleRow({
  team,
  canAdmin = false,
  busy = false,
  hasRoster = false,
  onOpenRoster,
  onRemove,
}) {
  const canOpen = hasRoster || canAdmin;

  return (
    <li>
      <span className="usapl-seed-place">—</span>
      <div className="usapl-seed-copy">
        {canOpen ? (
          <button
            type="button"
            className={`usapl-seed-name is-link${hasRoster ? ' has-roster' : ''}`}
            onClick={() => onOpenRoster?.(team)}
          >
            {team.teamName}
          </button>
        ) : (
          <span className="usapl-seed-name">{team.teamName}</span>
        )}
        {team.notes ? <p className="usapl-seed-titles">{team.notes}</p> : null}
        {canAdmin ? (
          <div className="usapl-seed-admin">
            <button
              type="button"
              className="usapl-btn-secondary usapl-seed-roster-btn"
              disabled={busy}
              onClick={() => onOpenRoster?.(team)}
            >
              {hasRoster ? 'Edit roster' : 'Add roster'}
            </button>
            <button
              type="button"
              className="usapl-btn-secondary usapl-seed-roster-btn"
              disabled={busy}
              onClick={() => {
                if (!window.confirm(`Remove ${team.teamName} from eligible teams?`)) return;
                Promise.resolve(onRemove?.(team.teamName)).catch(() => {});
              }}
            >
              Remove
            </button>
          </div>
        ) : null}
      </div>
      <span className="usapl-seed-wins">{hasRoster ? 'Roster posted' : 'No roster'}</span>
    </li>
  );
}
