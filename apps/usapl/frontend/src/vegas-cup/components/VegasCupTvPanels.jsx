import React, { useLayoutEffect, useRef, useState } from 'react';
import { phaseLabel, slotText, teamNameOf } from '../vcDisplay.js';
import { outcomeOf } from '../engine/vcOutcome.js';

/** Scales its content to fill the available box (bracket diagrams have fixed pixel sizes). */
export function FitToScreen({ children, max = 2 }) {
  const outer = useRef(null);
  const inner = useRef(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const fit = () => {
      const o = outer.current;
      const i = inner.current;
      if (!o || !i || !i.offsetWidth || !i.offsetHeight) return;
      setScale(Math.min(max, o.clientWidth / i.offsetWidth, o.clientHeight / i.offsetHeight));
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(fit);
    ro.observe(outer.current);
    ro.observe(inner.current);
    return () => ro.disconnect();
  }, [max]);
  return (
    <div className="vct-fit" ref={outer}>
      <div className="vct-fit-inner" ref={inner} style={{ transform: `scale(${scale})` }}>{children}</div>
    </div>
  );
}

/** Winner-first wording for one finished match: { winner, detail, score }. */
export function resultLine(view, m) {
  const out = outcomeOf(m.record);
  const name = (id) => teamNameOf(view, id);
  const r = m.record.result;
  if (!out) return { winner: '', detail: '', score: '' };
  if (out.doubleForfeit) return { winner: 'Double forfeit', detail: m.record.teams.map(name).join(' & '), score: '' };
  const loser = name(out.loserIds[0]);
  if (out.forfeit) return { winner: name(out.winnerId), detail: `${r.withdrawal ? 'withdrawal' : 'forfeit'} by ${loser}`, score: 'FF' };
  const score = r.kind === 'score'
    ? (out.winnerId === m.record.teams[0] ? `${r.scoreA}–${r.scoreB}` : `${r.scoreB}–${r.scoreA}`)
    : '';
  return { winner: name(out.winnerId), detail: `def. ${loser}`, score };
}

function MatchRow({ view, match, live }) {
  return (
    <div className={`vct-row${live ? ' vct-row--live' : ''}`} title={phaseLabel(match)}>
      <span className="vct-row-id">{match.id}<small>{match.discipline}</small></span>
      <span className="vct-row-teams">
        <span>{slotText(view, match.slots[0])}</span>
        <span className="vct-vs">vs</span>
        <span>{slotText(view, match.slots[1])}</span>
        {match.busyTeamIds?.length ? <small className="vct-row-note">after current match</small> : null}
      </span>
    </div>
  );
}

export function liveLists(view) {
  const inProgress = view.matches.filter((m) => m.status === 'in-progress');
  const ready = view.matches.filter((m) => m.status === 'ready')
    .sort((a, b) => (a.busyTeamIds.length ? 1 : 0) - (b.busyTeamIds.length ? 1 : 0));
  const recent = view.matches.filter((m) => m.record?.status === 'complete')
    .sort((a, b) => String(b.record.completedAt || '').localeCompare(String(a.record.completedAt || '')) || b.record.seq - a.record.seq);
  return { inProgress, ready, recent };
}

export function TvLivePanel({ view, recentCount = 8 }) {
  const { inProgress, ready, recent } = liveLists(view);
  return (
    <div className="vct-side">
      <section className="vct-block">
        <h2 className="vct-h vct-h--live">Now playing</h2>
        {inProgress.length
          ? inProgress.map((m) => <MatchRow key={m.id} view={view} match={m} live />)
          : <p className="vct-empty">No match in progress</p>}
      </section>
      <section className="vct-block vct-block--next">
        <h2 className="vct-h">Up next</h2>
        {ready.length
          ? ready.slice(0, 6).map((m) => <MatchRow key={m.id} view={view} match={m} />)
          : <p className="vct-empty">Waiting on results</p>}
      </section>
      <section className="vct-block vct-block--results">
        <h2 className="vct-h">Latest results</h2>
        {recent.length ? recent.slice(0, recentCount).map((m) => {
          const line = resultLine(view, m);
          return (
            <div key={m.id} className="vct-result">
              <span className="vct-result-id">{m.id}</span>
              <span className="vct-result-winner">{line.winner}</span>
              <span className="vct-result-score">{line.score}</span>
              <span className="vct-result-detail">{line.detail}</span>
            </div>
          );
        }) : <p className="vct-empty">No results yet</p>}
      </section>
    </div>
  );
}

export function TvPrelimStandings({ view }) {
  const positions = Object.fromEntries(view.prelim.matches.flatMap((m) => m.positions.map((p, i) => [m.slots[i]?.teamId || m.record?.teams?.[i], p])));
  const rows = [...view.prelim.standings].sort((x, y) => (positions[x.teamId] || '').localeCompare(positions[y.teamId] || ''));
  const bypass = view.teams.filter((t) => t.divisionWinner && t.status !== 'withdrawn' && t.status !== 'disqualified');
  return (
    <div className="vct-prelims">
      <h2 className="vct-h">Preliminary round · 8-ball</h2>
      <table className="vct-table">
        <thead><tr><th>Pos</th><th>Team</th><th>W</th><th>L</th><th>Pts</th><th>Diff</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.teamId}>
              <td>{positions[r.teamId] || ''}</td>
              <td>{teamNameOf(view, r.teamId)}</td>
              <td>{r.wins}</td>
              <td>{r.losses}</td>
              <td>{r.pointsFor}</td>
              <td>{r.differential > 0 ? `+${r.differential}` : r.differential}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {bypass.length ? (
        <p className="vct-note"><strong>Division winners (straight to the bracket):</strong> {bypass.map((t) => t.name).join(' · ')}</p>
      ) : null}
    </div>
  );
}

export function TvStandingsPanel({ results }) {
  return (
    <div className="vct-side">
      <section className="vct-block">
        <h2 className="vct-h">Final standings</h2>
        <table className="vct-table vct-table--compact">
          <tbody>
            {results.standings.map((s) => (
              <tr key={s.teamId} className={s.group === 'qualified' ? 'vct-row-q' : ''}>
                <td>{s.place || '—'}</td>
                <td>{results.lines.find((l) => l.teamId === s.teamId)?.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
