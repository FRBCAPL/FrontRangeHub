import React from 'react';
import VegasCupMatchCard from './VegasCupMatchCard.jsx';
import { teamNameOf } from '../vcDisplay.js';

function Issues({ view, dispatch, setMessage }) {
  const issues = view.issues;
  if (!issues.length) return null;
  const run = (type, payload) => {
    const res = dispatch(type, payload);
    setMessage(res.ok ? res.text : res.error);
  };
  return (
    <div className="vc-alert vc-alert--danger">
      <strong>Director attention needed</strong>
      <ul>
        {issues.map((issue, i) => (
          <li key={`${issue.type}-${i}`}>
            {issue.message}
            {issue.type === 'placement-conflict' ? (
              <span className="vc-inline">
                {issue.teamIds.map((id) => (
                  <button key={id} type="button" className="usapl-btn-secondary" onClick={() => {
                    if (window.confirm(`Director ruling: place ${teamNameOf(view, id)} as the eligible loser of ${issue.matchId}?`)) {
                      run('resolvePlacement', { matchId: issue.matchId, teamId: id });
                    }
                  }}>Place {teamNameOf(view, id)}</button>
                ))}
              </span>
            ) : null}
            {issue.type === 'stop-match' ? (
              <button type="button" className="usapl-btn-secondary" onClick={() => run('unstartMatch', { matchId: issue.matchId })}>Undo start of {issue.matchId}</button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function VegasCupControl({ view, dispatch, onAction, setMessage }) {
  const live = view.matches.filter((m) => m.status === 'in-progress');
  const ready = view.matches.filter((m) => m.status === 'ready');
  const waiting = view.matches.filter((m) => m.status === 'blocked');
  return (
    <div className="vc-control">
      <Issues view={view} dispatch={dispatch} setMessage={setMessage} />
      {view.qualifiers.length === 2 ? (
        <section className={`usapl-card vc-section vc-qualifiers${view.complete ? '' : ' vc-pending'}`}>
          <h2>{view.complete ? 'Vegas qualifiers' : 'Qualifiers (resolve the notice above to finish)'}</h2>
          <ol>
            {view.qualifiers.map((q) => <li key={q.teamId}><strong>{teamNameOf(view, q.teamId)}</strong> · {q.path}</li>)}
          </ol>
          {view.complete ? <p className="vc-muted">Tournament complete. No championship match is played between the qualifiers.</p> : null}
        </section>
      ) : null}
      {view.phase === 'prelims' && view.prelim.complete === false ? (
        <p className="vc-muted">Main bracket is generated automatically when all preliminary matches are resolved.</p>
      ) : null}
      <section className="vc-section">
        <h2>In progress ({live.length})</h2>
        <div className="vc-grid">{live.map((m) => <VegasCupMatchCard key={m.id} view={view} match={m} onAction={onAction} />)}</div>
        {!live.length ? <p className="vc-muted">No matches in progress.</p> : null}
      </section>
      <section className="vc-section">
        <h2>Ready to start ({ready.length})</h2>
        <div className="vc-grid">{ready.map((m) => <VegasCupMatchCard key={m.id} view={view} match={m} onAction={onAction} />)}</div>
        {!ready.length ? <p className="vc-muted">Nothing ready right now.</p> : null}
      </section>
      <section className="vc-section">
        <h2>Awaiting earlier results ({waiting.length})</h2>
        <div className="vc-grid">{waiting.map((m) => <VegasCupMatchCard key={m.id} view={view} match={m} onAction={onAction} compact />)}</div>
      </section>
    </div>
  );
}
