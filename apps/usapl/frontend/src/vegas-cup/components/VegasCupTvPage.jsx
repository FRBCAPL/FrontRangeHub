import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router-dom';
import { useScreenWakeLock, useVegasCupTvBoard } from '../hooks/useVegasCupTvBoard.js';
import { buildResults } from '../vcStats.js';
import VegasCupBracketDiagram from './VegasCupBracketDiagram.jsx';
import VegasCupDrawPreview, { OpeningRoundPreview } from './VegasCupDrawPreview.jsx';
import { FitToScreen, TvLivePanel, TvPrelimStandings, TvStandingsPanel } from './VegasCupTvPanels.jsx';
import './vegasCup.css';
import './vegasCupTv.css';

const STALE_MS = 20000;
const PHASE_TEXT = { setup: 'Getting ready', prelims: 'Preliminary round', main: 'Main bracket', complete: 'Final' };

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Header({ board, view, error, lastOk }) {
  const now = useClock();
  const stale = Boolean(error) && (!lastOk || now.getTime() - lastOk > STALE_MS);
  const [full, setFull] = useState(Boolean(document.fullscreenElement));
  useEffect(() => {
    const on = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  return (
    <header className="vct-header">
      <div className="vct-title">
        <span className="vct-name">{board?.name || 'Vegas Cup'}</span>
        {view ? <span className={`vct-phase vct-phase--${view.phase}`}>{PHASE_TEXT[view.phase] || view.phase}</span> : null}
      </div>
      <div className="vct-header-right">
        {stale
          ? <span className="vct-conn vct-conn--down">Reconnecting… last update {lastOk ? new Date(lastOk).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'none'}</span>
          : <span className="vct-conn">● Live</span>}
        <span className="vct-clock">{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
        {!full && document.documentElement.requestFullscreen ? (
          <button type="button" className="vct-full" onClick={() => document.documentElement.requestFullscreen().catch(() => {})}>Full screen</button>
        ) : null}
      </div>
    </header>
  );
}

function QualifierBanner({ view }) {
  if (!view.complete) return null;
  return (
    <div className="vct-banner">
      <span className="vct-banner-label">Qualified for Las Vegas</span>
      {view.qualifiers.map((q) => (
        <span key={q.teamId} className="vct-banner-team">★ {view.teamById[q.teamId]?.name}<small>{q.path}</small></span>
      ))}
    </div>
  );
}

function Body({ board, view }) {
  const results = useMemo(() => (view?.complete ? buildResults(view, board.state) : null), [view, board]);
  if (!view.started) {
    if (view.prelim.matches.length) {
      return <div className="vct-body vct-body--single"><main className="vct-main vct-draw"><VegasCupDrawPreview view={view} /></main></div>;
    }
    return (
      <div className="vct-message">
        <p>The bracket will appear here after the draw.</p>
        {view.teams.length ? <p className="vct-teams">{view.teams.map((t) => t.name).join(' · ')}</p> : null}
      </div>
    );
  }
  const main = view.phase === 'prelims'
    ? <div className="vct-draw"><TvPrelimStandings view={view} /><OpeningRoundPreview view={view} /></div>
    : <FitToScreen><VegasCupBracketDiagram view={view} /></FitToScreen>;
  return (
    <>
      <QualifierBanner view={view} />
      <div className="vct-body">
        <main className="vct-main">{main}</main>
        <aside className="vct-aside">{results ? <TvStandingsPanel results={results} /> : <TvLivePanel view={view} />}</aside>
      </div>
    </>
  );
}

/** Public, read-only, full-screen board for a TV. No login; refreshes itself. */
export default function VegasCupTvPage() {
  const { eventId } = useParams();
  const { board, view, error, lastOk } = useVegasCupTvBoard(eventId || null);
  useScreenWakeLock();

  useEffect(() => {
    const prev = document.title;
    document.title = board?.name ? `${board.name} · Live` : 'Vegas Cup · Live';
    document.body.classList.add('vct-open');
    return () => { document.title = prev; document.body.classList.remove('vct-open'); };
  }, [board?.name]);

  let content;
  if (board === undefined) content = <div className="vct-message"><p>{error || 'Loading…'}</p></div>;
  else if (board === null) content = <div className="vct-message"><p>No Vegas Cup event to show yet.</p></div>;
  else if (!view) content = <div className="vct-message"><p>This event could not be displayed.</p></div>;
  else content = <Body board={board} view={view} />;

  return createPortal(
    <div className="vc-page vct">
      <Header board={board} view={view} error={error} lastOk={lastOk} />
      {content}
    </div>,
    document.body,
  );
}
