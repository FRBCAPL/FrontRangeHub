import React from 'react';
import VegasCupMatchCard from './VegasCupMatchCard.jsx';
import VegasCupBracketDiagram from './VegasCupBracketDiagram.jsx';
import { OpeningRoundPreview } from './VegasCupDrawPreview.jsx';
import { teamNameOf } from '../vcDisplay.js';

const UPPER_ROUNDS = [['M1', 'M2', 'M3', 'M4'], ['M5', 'M6'], ['M7']];
const LOWER_ROUNDS = [['M8'], ['M9', 'M10'], ['M11', 'M12'], ['M13'], ['M14']];

function Column({ ids, view, onAction }) {
  return (
    <div className="vc-col">
      {ids.map((id) => {
        const m = view.matchById[id];
        if (!m || m.status === 'unused') return id === 'M8' ? <p key={id} className="vc-muted">M8 not used</p> : null;
        return <VegasCupMatchCard key={id} view={view} match={m} onAction={onAction} />;
      })}
    </div>
  );
}

export default function VegasCupBracket({ view, onAction }) {
  if (!view.main) {
    return (
      <div className="vc-bracket">
        <p className="vc-muted">The full main bracket appears once every preliminary match is resolved.</p>
        <OpeningRoundPreview view={view} />
      </div>
    );
  }
  const m8 = view.main.m8;
  let m8Note = 'No waiting team — M8 is not used.';
  if (m8.used) {
    const w = view.teams.find((t) => t.status === 'waiting');
    if (m8.from) m8Note = `M8: waiting team vs the first eligible upper-bracket loser (from ${m8.from}).`;
    else m8Note = `Waiting team${w ? ` ${w.name}` : ''} plays the first eligible upper-bracket loser (in match-number order${m8.waitingOn ? `; waiting on ${m8.waitingOn}` : ''}).`;
  }
  return (
    <div className="vc-bracket">
      <p className="vc-muted">
        {view.locked ? 'Bracket locked: main-bracket play has started.' : 'Bracket can still change if a preliminary score is corrected (until the first main-bracket match starts).'} {m8Note}
      </p>
      <section className="vc-section">
        <VegasCupBracketDiagram view={view} onAction={onAction} />
      </section>
      <h2 className="vc-cards-title">Match cards</h2>
      <section className="vc-section">
        <h2>Upper bracket · 8-ball</h2>
        <div className="vc-rounds">{UPPER_ROUNDS.map((ids) => <Column key={ids[0]} ids={ids} view={view} onAction={onAction} />)}</div>
        <p className="vc-muted">Winner of M7 qualifies (upper-bracket survivor).</p>
      </section>
      <section className="vc-section">
        <h2>Lower bracket · 10-ball</h2>
        <div className="vc-rounds">{LOWER_ROUNDS.map((ids) => <Column key={ids[0]} ids={ids} view={view} onAction={onAction} />)}</div>
        <p className="vc-muted">Winner of M14 qualifies (lower-bracket survivor). A second loss eliminates any team.</p>
      </section>
      {view.qualifiers.length ? (
        <p><strong>Qualifiers:</strong> {view.qualifiers.map((q) => teamNameOf(view, q.teamId)).join(' & ')}</p>
      ) : null}
    </div>
  );
}
