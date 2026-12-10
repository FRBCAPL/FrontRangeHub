import React, { useState } from 'react';
import { teamNameOf } from '../vcDisplay.js';
import useBackClose from '@shared/hooks/useBackClose.js';

/** Modal for entering or correcting one team-match result. */
export default function VegasCupResultForm({ view, match, mode, onSubmit, onClear, onClose }) {
  const teams = match.record?.teams || match.slots.map((s) => s.teamId);
  const [a, b] = teams;
  const prelim = match.phase === 'prelim';
  const [kind, setKind] = useState(prelim ? 'score' : 'winner');
  const [scoreA, setScoreA] = useState('');
  const [scoreB, setScoreB] = useState('');
  const [winnerId, setWinnerId] = useState('');
  const [forfeitTeamId, setForfeitTeamId] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const name = (id) => teamNameOf(view, id);

  useBackClose(true, onClose);

  function buildResult() {
    if (kind === 'score') {
      const x = Number(scoreA);
      const y = Number(scoreB);
      if (scoreA === '' || scoreB === '' || !Number.isInteger(x) || !Number.isInteger(y)) return { error: 'Enter both final team scores.' };
      return { result: { kind: 'score', scoreA: x, scoreB: y }, text: `${name(a)} ${x} – ${y} ${name(b)}` };
    }
    if (kind === 'winner') {
      if (!winnerId) return { error: 'Select the winning team.' };
      return { result: { kind: 'winner', winnerId }, text: `${name(winnerId)} wins` };
    }
    if (kind === 'forfeit') {
      if (!forfeitTeamId) return { error: 'Select the team that forfeited.' };
      return { result: { kind: 'forfeit', forfeitTeamId }, text: `${name(forfeitTeamId)} forfeits (loss); opponent gets the win` };
    }
    return { result: { kind: 'double-forfeit' }, text: 'Double forfeit — both teams take a loss, neither advances' };
  }

  function review(e) {
    e.preventDefault();
    const built = buildResult();
    setError(built.error || '');
    if (!built.error) setConfirming(built);
  }

  function confirm() {
    const res = onSubmit(confirming.result);
    if (res.ok) onClose();
    else { setError(res.error); setConfirming(false); }
  }

  const option = (value, label) => (
    <label className="vc-check"><input type="radio" name="vc-kind" checked={kind === value} onChange={() => setKind(value)} /> {label}</label>
  );

  return (
    <div className="vc-modal-backdrop" role="dialog" aria-modal="true" aria-label={`${mode === 'correct' ? 'Correct' : 'Enter'} result for ${match.id}`}>
      <form className="vc-modal" onSubmit={review}>
        <h3>{mode === 'correct' ? 'Correct' : 'Enter'} result · {match.id} · {match.discipline}</h3>
        <p>{name(a)} vs {name(b)}</p>
        <div className="vc-kind">
          {prelim ? option('score', 'Final team scores') : option('winner', 'Select winner')}
          {option('forfeit', 'Forfeit')}
          {option('double-forfeit', 'Double forfeit')}
        </div>
        {kind === 'score' ? (
          <div className="vc-scores">
            <label className="vc-field">{name(a)}<input inputMode="numeric" value={scoreA} onChange={(e) => setScoreA(e.target.value.replace(/\D/g, ''))} autoFocus /></label>
            <label className="vc-field">{name(b)}<input inputMode="numeric" value={scoreB} onChange={(e) => setScoreB(e.target.value.replace(/\D/g, ''))} /></label>
            <p className="vc-muted">Enter the actual team scores at the mathematical clinch.</p>
          </div>
        ) : null}
        {kind === 'winner' ? (
          <div className="vc-choice">
            {teams.map((id) => (
              <button type="button" key={id} className={winnerId === id ? 'usapl-btn' : 'usapl-btn-secondary'} onClick={() => setWinnerId(id)}>{name(id)}</button>
            ))}
          </div>
        ) : null}
        {kind === 'forfeit' ? (
          <div className="vc-choice">
            {teams.map((id) => (
              <button type="button" key={id} className={forfeitTeamId === id ? 'usapl-btn' : 'usapl-btn-secondary'} onClick={() => setForfeitTeamId(id)}>{name(id)} forfeited</button>
            ))}
          </div>
        ) : null}
        {error ? <p className="usapl-error">{error}</p> : null}
        {confirming ? (
          <div className="vc-confirm">
            <p><strong>Record {match.id}:</strong> {confirming.text}?</p>
            <button type="button" className="usapl-btn" onClick={confirm}>Confirm</button>
            <button type="button" className="usapl-btn-secondary" onClick={() => setConfirming(false)}>Back</button>
          </div>
        ) : (
          <div className="vc-modal-actions">
            <button type="submit" className="usapl-btn">Review</button>
            {mode === 'correct' && onClear ? (
              <button type="button" className="usapl-btn-secondary" onClick={() => {
                const res = onClear();
                if (res.ok) onClose(); else setError(res.error);
              }}>Clear result (back to in progress)</button>
            ) : null}
            <button type="button" className="usapl-btn-secondary" onClick={onClose}>Cancel</button>
          </div>
        )}
      </form>
    </div>
  );
}
