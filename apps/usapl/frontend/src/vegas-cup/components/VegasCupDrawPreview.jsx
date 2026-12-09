import React from 'react';
import { resultText, slotText, teamNameOf } from '../vcDisplay.js';

const OPENING = ['M1', 'M2', 'M3', 'M4'];
const SURVIVOR = 'Preliminary survivor';
const OUT = new Set(['withdrawn', 'disqualified']);

/** Opening-round view before survivors are placed: drawn division winners, open spots. */
export function openingRound(view) {
  const byMatch = Object.fromEntries(view.dwDraw
    .filter((d) => !OUT.has(view.teamById[d.teamId]?.status))
    .map((d) => [d.matchId, d.teamId]));
  return OPENING.map((id) => ({ id, top: byMatch[id] ? teamNameOf(view, byMatch[id]) : SURVIVOR, drawn: Boolean(byMatch[id]) }));
}

function SectionHead({ title, startTime }) {
  return (
    <h3 className="vcp-h">
      {title}
      {startTime ? <span className="vcp-time">Starts {startTime}</span> : null}
    </h3>
  );
}

export function PrelimMatchups({ view, startTime }) {
  if (!view.prelim.matches.length) return null;
  return (
    <div className="vcp-block">
      <SectionHead title="Preliminary round · 8-ball" startTime={startTime} />
      <div className="vcp-grid">
        {view.prelim.matches.map((m) => {
          const done = m.record?.status === 'complete';
          return (
            <div key={m.id} className={`vcp-match${done ? ' vcp-match--done' : ''}${m.status === 'in-progress' ? ' vcp-match--live' : ''}`}>
              <div className="vcp-head"><strong>{m.id}</strong><span>{m.positions.join(' vs ')}</span>{m.status === 'in-progress' ? <span className="vcp-live">Playing</span> : null}</div>
              {done
                ? <div className="vcp-result">{resultText(view, m)}</div>
                : [0, 1].map((i) => <div key={i} className="vcp-slot">{slotText(view, m.slots[i])}</div>)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function OpeningRoundPreview({ view, startTime }) {
  if (view.main || !view.dwDraw.length) return null;
  return (
    <div className="vcp-block">
      <SectionHead title="Main bracket round 1 · 8-ball" startTime={startTime} />
      <div className="vcp-grid">
        {openingRound(view).map((m) => (
          <div key={m.id} className="vcp-match">
            <div className="vcp-head"><strong>{m.id}</strong><span>Upper bracket</span></div>
            <div className={`vcp-slot${m.drawn ? ' vcp-slot--dw' : ' vcp-slot--open'}`}>{m.drawn ? `★ ${m.top}` : m.top}</div>
            <div className="vcp-slot vcp-slot--open">{SURVIVOR}</div>
          </div>
        ))}
      </div>
      <p className="vcp-note">★ Division winners (drawn). Preliminary survivors are drawn into the open spots when the preliminary round ends; any spot left over is a bye.</p>
    </div>
  );
}

/** The draw as players see it: preliminary matchups and the division winners' round-1 matches. */
export default function VegasCupDrawPreview({ view, startTimes = {} }) {
  return (
    <div className="vcp">
      <PrelimMatchups view={view} startTime={startTimes.prelim} />
      <OpeningRoundPreview view={view} startTime={startTimes.main} />
    </div>
  );
}
