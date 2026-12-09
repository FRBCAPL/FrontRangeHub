import React from 'react';

export default function UsaplVegasSeedRow({
  row,
  canAdmin = false,
  busy = false,
  hasRoster = false,
  onEligibleChange,
  onOpenRoster,
}) {
  const eligible = row.eligible !== false;
  const canOpen = hasRoster || canAdmin;

  return (
    <li className={eligible ? undefined : 'is-ineligible'}>
      <span className={`usapl-seed-place${eligible ? '' : ' is-dq'}`}>{row.seedLabel}</span>
      <div className="usapl-seed-copy">
        {canOpen ? (
          <button
            type="button"
            className={`usapl-seed-name is-link${hasRoster ? ' has-roster' : ''}`}
            onClick={() => onOpenRoster?.(row)}
          >
            {row.displayName}
          </button>
        ) : (
          <span className="usapl-seed-name">{row.displayName}</span>
        )}
        {row.titles?.length ? (
          <p className="usapl-seed-titles">{row.titles.join(' · ')}</p>
        ) : null}
        {!eligible && row.reason ? (
          <p className="usapl-seed-titles">{row.reason}</p>
        ) : null}
        {canAdmin ? (
          <div className="usapl-seed-admin">
            <label className="usapl-seed-dq">
              <input
                type="checkbox"
                checked={!eligible}
                disabled={busy}
                onChange={() => {
                  Promise.resolve(onEligibleChange?.(row.name, !eligible)).catch(() => {});
                }}
              />
              Not eligible (inactive)
            </label>
            <button
              type="button"
              className="usapl-btn-secondary usapl-seed-roster-btn"
              disabled={busy}
              onClick={() => onOpenRoster?.(row)}
            >
              {hasRoster ? 'Edit roster' : 'Add roster'}
            </button>
          </div>
        ) : null}
      </div>
      <span className="usapl-seed-wins">
        {row.wins} {row.wins === 1 ? 'division' : 'divisions'}
      </span>
    </li>
  );
}
