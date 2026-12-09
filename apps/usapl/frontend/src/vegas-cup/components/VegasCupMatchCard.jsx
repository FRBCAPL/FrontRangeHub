import React from 'react';
import { STATUS_LABELS, phaseLabel, resultText, slotText } from '../vcDisplay.js';

function TeamLine({ view, slot, match }) {
  const team = slot?.kind === 'team' ? view.teamById[slot.teamId] : null;
  const isWinner = team && match.winnerId === team.id && match.status === 'complete';
  const isLoser = team && match.loserIds.includes(team.id);
  return (
    <div className={`vc-team-line${isWinner ? ' vc-win' : ''}${isLoser ? ' vc-lose' : ''}`}>
      <span>{slotText(view, slot)}</span>
      {team ? <span className="vc-losses" title="Current total losses">{team.losses} L</span> : null}
    </div>
  );
}

/** One team match with the controls that apply to its current status. */
export default function VegasCupMatchCard({ view, match, onAction, compact = false }) {
  const status = match.status;
  const busy = match.busyTeamIds?.length > 0;
  const result = resultText(view, match);
  const withdrawalForfeit = match.record?.result?.withdrawal;
  return (
    <article className={`vc-match vc-match--${status}`}>
      <header>
        <strong>{match.id}</strong>
        <span className="vc-tag">{match.discipline}</span>
        <span className="vc-muted">{phaseLabel(match)}</span>
        <span className={`vc-status vc-status--${status}`}>{STATUS_LABELS[status] || status}</span>
      </header>
      {match.slots.map((slot, i) => <TeamLine key={i} view={view} slot={slot} match={match} />)}
      {result ? <p className="vc-result">{result}</p> : null}
      {busy && status === 'ready' ? <p className="vc-muted">Waiting: a team is still playing another match.</p> : null}
      {!compact ? (
        <div className="vc-match-actions">
          {status === 'ready' ? (
            <>
              <button type="button" className="usapl-btn" disabled={busy} onClick={() => onAction('start', match)}>Start match</button>
              <button type="button" className="usapl-btn-secondary" disabled={busy} onClick={() => onAction('result', match)}>Enter result / forfeit</button>
            </>
          ) : null}
          {status === 'in-progress' ? (
            <>
              <button type="button" className="usapl-btn" onClick={() => onAction('result', match)}>Enter result</button>
              <button type="button" className="usapl-btn-secondary" onClick={() => onAction('unstart', match)}>Undo start</button>
            </>
          ) : null}
          {status === 'complete' && !withdrawalForfeit ? (
            <button type="button" className="usapl-btn-secondary" onClick={() => onAction('correct', match)}>Correct result</button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
