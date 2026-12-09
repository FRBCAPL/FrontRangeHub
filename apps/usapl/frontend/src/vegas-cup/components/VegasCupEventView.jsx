import React, { useState } from 'react';
import { useVegasCupEvent } from '../hooks/useVegasCupEvent.js';
import VegasCupSaveStatus from './VegasCupSaveStatus.jsx';
import VegasCupRecoveryPrompt from './VegasCupRecoveryPrompt.jsx';
import VegasCupSetup from './VegasCupSetup.jsx';
import VegasCupControl from './VegasCupControl.jsx';
import VegasCupPrelims from './VegasCupPrelims.jsx';
import VegasCupBracket from './VegasCupBracket.jsx';
import VegasCupTeams from './VegasCupTeams.jsx';
import VegasCupHistory from './VegasCupHistory.jsx';
import VegasCupResults from './VegasCupResults.jsx';
import VegasCupResultForm from './VegasCupResultForm.jsx';

const LIVE_TABS = [['control', 'Control'], ['prelims', 'Preliminaries'], ['bracket', 'Bracket'], ['teams', 'Teams'], ['results', 'Results'], ['log', 'Log']];

export default function VegasCupEventView({ eventId, year, onClose }) {
  const ev = useVegasCupEvent(eventId);
  const [tab, setTab] = useState('control');
  const [modal, setModal] = useState(null);
  const [message, setMessage] = useState('');

  if (ev.loadError) {
    return (
      <div className="vc-alert vc-alert--danger">
        <p>{ev.loadError}</p>
        <button type="button" className="usapl-btn" onClick={ev.reload}>Try again</button>
        <button type="button" className="usapl-btn-secondary" onClick={onClose}>Back to events</button>
      </div>
    );
  }
  if (!ev.view) return <p className="usapl-lede">Loading event…</p>;

  const { view, state, dispatch } = ev;
  const say = (res) => setMessage(res.ok ? [res.text, ...(res.notes || [])].filter(Boolean).join(' ') : res.error);

  function onAction(kind, match) {
    if (kind === 'start') say(dispatch('startMatch', { matchId: match.id }));
    else if (kind === 'unstart') say(dispatch('unstartMatch', { matchId: match.id }));
    else setModal({ match, mode: kind === 'correct' ? 'correct' : 'enter' });
  }

  const tabs = view.started ? LIVE_TABS : [['setup', 'Setup'], ['log', 'Log']];
  const activeTab = tabs.some(([id]) => id === tab) ? tab : tabs[0][0];

  return (
    <div className="vc-event">
      <div className="vc-event-head">
        <h2>{ev.row?.name}</h2>
        <span className={`vc-phase vc-phase--${view.phase}`}>{view.phase === 'complete' ? 'Complete' : view.phase}</span>
        <a className="usapl-btn-secondary" href={`#/usapl/vegas-cup/tv/${eventId}`} target="_blank" rel="noreferrer"
          title="Public read-only board for a TV. /#/usapl/vegas-cup/tv shows the newest non-rehearsal event.">TV display</a>
        <button type="button" className="usapl-btn-secondary" onClick={onClose}>All events</button>
      </div>
      <VegasCupSaveStatus
        eventId={eventId}
        row={ev.row}
        state={state}
        sync={ev.sync}
        onRetry={ev.retrySave}
        onReload={ev.reload}
        onRestore={(s) => say(ev.restoreState(s) ? { ok: true, text: 'Backup restored; saving as a new revision.' } : { ok: false, error: 'Restore blocked: reload first.' })}
      />
      <VegasCupRecoveryPrompt recovery={ev.recovery} row={ev.row} onRestore={ev.restoreState} onDismiss={ev.dismissRecovery} />
      {message ? <p className="vc-message" role="status">{message} <button type="button" className="vc-link" onClick={() => setMessage('')}>dismiss</button></p> : null}
      <div className="usapl-choice-row vc-tabs" role="tablist">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={activeTab === id}
            className={`usapl-choice ${activeTab === id ? 'selected' : ''}`} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {activeTab === 'setup' ? <VegasCupSetup state={state} view={view} dispatch={dispatch} year={year} /> : null}
      {activeTab === 'control' ? <VegasCupControl view={view} dispatch={dispatch} onAction={onAction} setMessage={setMessage} /> : null}
      {activeTab === 'prelims' ? <VegasCupPrelims view={view} onAction={onAction} /> : null}
      {activeTab === 'bracket' ? <VegasCupBracket view={view} onAction={onAction} /> : null}
      {activeTab === 'teams' ? <VegasCupTeams view={view} dispatch={dispatch} setMessage={setMessage} /> : null}
      {activeTab === 'results' ? <VegasCupResults view={view} state={state} title={ev.row?.name} /> : null}
      {activeTab === 'log' ? <VegasCupHistory state={state} /> : null}
      {modal ? (
        <VegasCupResultForm
          view={view}
          match={view.matchById[modal.match.id] || modal.match}
          mode={modal.mode}
          onClose={() => setModal(null)}
          onSubmit={(result) => {
            const res = dispatch(modal.mode === 'correct' ? 'correctResult' : 'recordResult', { matchId: modal.match.id, result });
            say(res);
            return res;
          }}
          onClear={() => {
            const res = dispatch('clearResult', { matchId: modal.match.id });
            say(res);
            return res;
          }}
        />
      ) : null}
    </div>
  );
}
