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
    <li className="usapl-seed-row is-eligible-team">
      <span className="usapl-seed-badge is-eligible" aria-label="Eligible">✓</span>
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
        {team.notes ? <p className="usapl-seed-reason">{team.notes}</p> : null}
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
      <div className="usapl-seed-side">
        {hasRoster ? (
          <button
            type="button"
            className="usapl-seed-roster-chip"
            onClick={() => onOpenRoster?.(team)}
          >
            Roster ›
          </button>
        ) : (
          <span className="usapl-seed-roster-none">No roster yet</span>
        )}
      </div>
    </li>
  );
}
