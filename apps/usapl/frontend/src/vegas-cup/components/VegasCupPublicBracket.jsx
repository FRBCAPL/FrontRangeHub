import React from 'react';
import { Link } from 'react-router-dom';
import { useVegasCupTvBoard } from '../hooks/useVegasCupTvBoard.js';
import VegasCupBracketDiagram from './VegasCupBracketDiagram.jsx';
import VegasCupDrawPreview from './VegasCupDrawPreview.jsx';
import { TvLivePanel } from './VegasCupTvPanels.jsx';
import { USAPL_VEGAS_CUP } from '../../data/usaplVegasCup.js';
import './vegasCup.css';
import './vegasCupTv.css';
import './vegasCupPublic.css';

const START_TIMES = { prelim: USAPL_VEGAS_CUP.vegasStartTime, main: USAPL_VEGAS_CUP.vegasMainBracketStart };

/** Read-only bracket body shared by the public page card; exported for tests. */
export function PublicBracketBody({ view, startTimes = START_TIMES }) {
  if (view.complete) {
    return (
      <>
        <div className="vcpub-qualified">
          <span>Qualified for Las Vegas</span>
          {view.qualifiers.map((q) => <strong key={q.teamId}>★ {view.teamById[q.teamId]?.name}</strong>)}
        </div>
        <VegasCupBracketDiagram view={view} />
      </>
    );
  }
  if (view.main) {
    return (
      <>
        <div className="vcpub-live"><TvLivePanel view={view} recentCount={4} /></div>
        <VegasCupBracketDiagram view={view} />
      </>
    );
  }
  if (!view.started) return <VegasCupDrawPreview view={view} startTimes={startTimes} />;
  return (
    <>
      <div className="vcpub-live"><TvLivePanel view={view} recentCount={4} /></div>
      <VegasCupDrawPreview view={view} startTimes={startTimes} />
    </>
  );
}

/** Vegas Cup page card: the newest non-rehearsal event, shown once the draw is made. */
export default function VegasCupPublicBracket({ title = 'Vegas Cup Bracket' }) {
  const { view } = useVegasCupTvBoard(null);
  if (!view || !view.prelim.matches.length) return null;
  return (
    <article className="usapl-vegas-card is-wide vc-page vcpub" id="vegas-bracket">
      <div className="vcpub-head">
        <h2>{title}</h2>
        <Link className="usapl-btn-secondary" to="/usapl/vegas-cup/tv">Full-screen board</Link>
      </div>
      <PublicBracketBody view={view} />
      <p className="vcpub-note">Updates as results are entered.</p>
    </article>
  );
}
