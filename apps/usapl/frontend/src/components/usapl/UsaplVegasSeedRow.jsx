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
  const isTop = eligible && row.seed === 1;

  return (
    <li className={`usapl-seed-row${eligible ? '' : ' is-ineligible'}${isTop ? ' is-top' : ''}`}>
      <span className={`usapl-seed-badge${eligible ? '' : ' is-dq'}`}>{row.seedLabel}</span>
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
          <div className="usapl-seed-chips">
            {row.titles.map((title) => (
              <span key={title} className="usapl-seed-chip">{title}</span>
            ))}
          </div>
        ) : null}
        {!eligible && row.reason ? <p className="usapl-seed-reason">{row.reason}</p> : null}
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
      <div className="usapl-seed-side">
        <span className="usapl-seed-wins">
          {row.wins} {row.wins === 1 ? 'win' : 'wins'}
        </span>
        {hasRoster ? (
          <button
            type="button"
            className="usapl-seed-roster-chip"
            onClick={() => onOpenRoster?.(row)}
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
