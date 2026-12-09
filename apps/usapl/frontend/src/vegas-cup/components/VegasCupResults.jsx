import React, { useMemo, useState } from 'react';
import { buildResults, resultsText } from '../vcStats.js';
import { resultText, teamNameOf } from '../vcDisplay.js';

function Stat({ label, value }) {
  return (
    <div className="vc-stat">
      <span className="vc-stat-value">{value}</span>
      <span className="vc-stat-label">{label}</span>
    </div>
  );
}

const record = (w, l) => `${w}–${l}`;
const signed = (n) => (n > 0 ? `+${n}` : String(n));

export default function VegasCupResults({ view, state, title }) {
  const results = useMemo(() => buildResults(view, state), [view, state]);
  const [copied, setCopied] = useState('');
  const { summary } = results;

  async function copySummary() {
    try {
      await navigator.clipboard.writeText(resultsText(view, results, title));
      setCopied('Results copied — paste them into a message or post.');
    } catch {
      setCopied('Copy failed. Select the standings table and copy it instead.');
    }
  }

  return (
    <div className="vc-results">
      <section className="vc-section">
        <div className="vc-stats">
          <Stat label="Matches played" value={summary.played} />
          <Stat label="Matches left" value={view.complete ? 0 : summary.remaining} />
          <Stat label="Teams still in" value={`${summary.teamsAlive} / ${summary.teams}`} />
          <Stat label="Byes" value={summary.byes} />
          <Stat label="Forfeits" value={summary.forfeits} />
          <Stat label="Corrections" value={summary.corrections} />
          {summary.withdrawals ? <Stat label="Withdrawn / DQ" value={summary.withdrawals} /> : null}
        </div>
      </section>

      {results.qualifiers.length ? (
        <section className={`usapl-card vc-section vc-qualifiers${view.complete ? '' : ' vc-pending'}`}>
          <h2>{view.complete ? 'Vegas qualifiers' : 'Last two teams (finish open matches to confirm)'}</h2>
          <ol>{results.qualifiers.map((q) => <li key={q.teamId}><strong>{q.name}</strong>{q.path ? ` — ${q.path}` : ''}</li>)}</ol>
        </section>
      ) : null}

      <section className="usapl-card vc-section">
        <div className="vc-results-head">
          <h2>{view.complete ? 'Final standings' : 'Standings so far'}</h2>
          <button type="button" className="usapl-btn-secondary" onClick={copySummary}>Copy results</button>
        </div>
        {copied ? <p className="vc-muted" role="status">{copied}</p> : null}
        <table className="vc-table">
          <thead><tr><th>Place</th><th>Team</th><th>Finish</th></tr></thead>
          <tbody>
            {results.standings.map((s) => (
              <tr key={s.teamId} className={`vc-team-${s.group === 'qualified' ? 'qualified' : s.group === 'removed' ? 'withdrawn' : s.group === 'eliminated' ? 'eliminated' : 'active'}`}>
                <td>{s.place || '—'}</td>
                <td>{teamNameOf(view, s.teamId)}</td>
                <td>{s.label}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="vc-muted">Teams knocked out in the same round share a place (T-). Both qualifiers advance, so they share “Q”.</p>
      </section>

      <section className="usapl-card vc-section">
        <h2>Team stats</h2>
        <div className="vc-table-scroll">
          <table className="vc-table">
            <thead>
              <tr>
                <th>Team</th><th>Prelim W–L</th><th>Prelim pts (for–against)</th><th>Diff</th>
                <th>Bracket W–L</th><th>Overall W–L</th><th>Byes</th><th>Forfeits (won / lost)</th>
              </tr>
            </thead>
            <tbody>
              {results.lines.map((l) => {
                const prelimPlayed = l.prelim.wins + l.prelim.losses;
                return (
                  <tr key={l.teamId}>
                    <td>{l.name}{l.divisionWinner ? ' ★' : ''}</td>
                    <td>{prelimPlayed ? record(l.prelim.wins, l.prelim.losses) : 'Bypassed'}</td>
                    <td>{prelimPlayed ? `${l.prelim.pointsFor}–${l.prelim.pointsAgainst}` : '—'}</td>
                    <td>{prelimPlayed ? signed(l.prelim.pointsFor - l.prelim.pointsAgainst) : '—'}</td>
                    <td>{record(l.bracket.wins, l.bracket.losses)}</td>
                    <td>{record(l.prelim.wins + l.bracket.wins, l.prelim.losses + l.bracket.losses)}</td>
                    <td>{l.byes || '—'}</td>
                    <td>{l.forfeitWins || l.forfeitLosses ? `${l.forfeitWins} / ${l.forfeitLosses}` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="vc-muted">★ division winner (bypassed the preliminaries). Byes and “advances” are not wins.</p>
      </section>

      <section className="usapl-card vc-section">
        <h2>All results</h2>
        {!results.matches.length ? <p className="vc-muted">No results yet.</p> : (
          <table className="vc-table">
            <thead><tr><th>Match</th><th>Game</th><th>Result</th></tr></thead>
            <tbody>
              {results.matches.map((m) => (
                <tr key={m.id}>
                  <td>{m.id}</td>
                  <td>{m.discipline}</td>
                  <td>{resultText(view, m)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
