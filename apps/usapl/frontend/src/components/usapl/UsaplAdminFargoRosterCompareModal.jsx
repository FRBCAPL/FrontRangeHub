import React, { useMemo } from 'react';
import { postedRosterMatcher } from '../../data/usaplFargoRosterCompare.js';
import UsaplDivisionFactsModal from './UsaplDivisionFactsModal.jsx';

function Chips({ player }) {
  const chips = [
    player.eightBall ? (player.coreEightBall ? ['8-Ball core', 'core'] : ['8-Ball', 'ok']) : null,
    player.tenBall ? (player.coreTenBall ? ['10-Ball core', 'core'] : ['10-Ball', 'ok']) : null,
  ].filter(Boolean);
  if (!chips.length) return <span className="usapl-fargo-chip is-none">no boxes ticked</span>;
  return chips.map(([label, tone]) => <span key={label} className={`usapl-fargo-chip is-${tone}`}>{label}</span>);
}

function findMatch(rows, name) {
  return rows.find((r) => postedRosterMatcher([r])(name)) || null;
}

/** Posted tournament roster beside the team's FargoRate-eligible players. */
export default function UsaplAdminFargoRosterCompareModal({ team, busy = false, onEdit, onReplace, onClose }) {
  const posted = team.existing?.players || [];
  const eligible = useMemo(() => team.rows.filter((r) => r.qualifies), [team.rows]);
  const onRoster = useMemo(() => postedRosterMatcher(posted), [posted]);
  const missing = eligible.filter((r) => !onRoster(r.name)).length;
  const notEligible = posted.filter((p) => !findMatch(eligible, p.name)).length;

  return (
    <UsaplDivisionFactsModal
      kicker="Tournament roster vs FargoRate"
      title={team.siteName || team.fargoName}
      onClose={onClose}
      className="usapl-fargo-compare-modal"
      footer={(
        <>
          <button type="button" className="usapl-btn-secondary" onClick={onEdit}>Edit roster</button>
          <button type="button" className="usapl-btn-secondary" disabled={busy || !eligible.length} onClick={onReplace}>
            {busy ? 'Saving…' : `Replace roster with the ${eligible.length} eligible`}
          </button>
          <button type="button" className="usapl-btn" onClick={onClose}>Close</button>
        </>
      )}
    >
      <p className="usapl-meta">
        {notEligible ? `${notEligible} on the roster aren't eligible per FargoRate. ` : 'Everyone on the roster is eligible per FargoRate. '}
        {missing ? `${missing} eligible player${missing === 1 ? ' is' : 's are'} not on the roster.` : 'Every eligible player is on the roster.'}
      </p>
      <div className="usapl-fargo-compare-cols">
        <section>
          <h4>Tournament roster ({posted.length})</h4>
          {!posted.length ? <p className="usapl-meta">No roster posted.</p> : null}
          <ul>
            {posted.map((p) => {
              const match = findMatch(eligible, p.name);
              return (
                <li key={p.name} className={match ? '' : 'is-flag'}>
                  <div className="usapl-fargo-compare-name">
                    {p.name}
                    {match ? <span className="usapl-fargo-onroster" title="Eligible per FargoRate">✓</span> : null}
                  </div>
                  <div className="usapl-fargo-compare-chips">
                    <Chips player={p} />
                    {!match ? <span className="usapl-fargo-chip is-flag">not eligible per FargoRate</span> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
        <section>
          <h4>Eligible from FargoRate ({eligible.length})</h4>
          {!eligible.length ? <p className="usapl-meta">No eligible players found.</p> : null}
          <ul>
            {eligible.map((r) => {
              const listed = onRoster(r.name);
              return (
                <li key={r.name} className={listed ? '' : 'is-missing'}>
                  <div className="usapl-fargo-compare-name">
                    {r.name}
                    {listed ? <span className="usapl-fargo-onroster" title="On tournament roster">✓</span> : null}
                  </div>
                  <div className="usapl-fargo-compare-chips">
                    <Chips player={r} />
                    {!listed ? <span className="usapl-fargo-chip is-missing">not on roster</span> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </UsaplDivisionFactsModal>
  );
}
