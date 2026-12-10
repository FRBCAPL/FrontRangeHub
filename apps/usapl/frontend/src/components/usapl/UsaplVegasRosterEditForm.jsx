import React, { useState } from 'react';
import {
  capitalizeUsaplPersonName,
  emptyUsaplVegasPlayer,
  normalizeUsaplVegasPlayer,
} from '../../services/usaplVegasRosters.js';
import UsaplVegasFargoImport from './UsaplVegasFargoImport.jsx';

function blankPlayers(players) {
  const rows = (players || []).map(normalizeUsaplVegasPlayer).filter((row) => row.name);
  while (rows.length < 5) rows.push(emptyUsaplVegasPlayer());
  return rows;
}

export const VEGAS_ROSTER_FORM_ID = 'usapl-vegas-roster-edit-form';

export default function UsaplVegasRosterEditForm({
  teamName,
  roster,
  busy = false,
  onSave,
  onClear,
  formId = VEGAS_ROSTER_FORM_ID,
}) {
  const [players, setPlayers] = useState(() => blankPlayers(roster?.players));
  const [notes, setNotes] = useState(() => String(roster?.notes || ''));
  const [error, setError] = useState('');

  const patchPlayer = (index, patch) => {
    setPlayers((prev) => prev.map((row, i) => {
      if (i !== index) return row;
      const next = { ...row, ...patch };
      if (next.eightBall === false) next.coreEightBall = false;
      if (next.tenBall === false) next.coreTenBall = false;
      return next;
    }));
  };

  const setName = (index, value) => {
    const trailing = /\s$/.test(value) ? ' ' : '';
    patchPlayer(index, { name: `${capitalizeUsaplPersonName(value)}${trailing}` });
  };

  const addPlayer = () => setPlayers((prev) => [...prev, emptyUsaplVegasPlayer()]);

  const removePlayer = (index) => {
    setPlayers((prev) => {
      const next = prev.filter((_, i) => i !== index);
      return next.length ? next : [emptyUsaplVegasPlayer()];
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    try {
      await onSave?.({
        teamName,
        players: players
          .map((row) => normalizeUsaplVegasPlayer({
            ...row,
            name: capitalizeUsaplPersonName(row.name),
          }))
          .filter((row) => row.name),
        notes,
      });
    } catch (err) {
      setError(err?.message || 'Could not save roster.');
    }
  };

  const clear = async () => {
    if (!roster?.players?.length) return;
    if (!window.confirm(`Remove the tournament roster for ${teamName}?`)) return;
    setError('');
    try {
      await onClear?.(teamName);
    } catch (err) {
      setError(err?.message || 'Could not clear roster.');
    }
  };

  return (
    <form id={formId} className="usapl-vegas-roster-edit" onSubmit={submit}>
      <p className="usapl-meta">Eligible tournament roster for {teamName}.</p>
      <UsaplVegasFargoImport
        teamName={teamName}
        busy={busy}
        hasPlayers={players.some((row) => row.name.trim())}
        onApply={(rows) => setPlayers(blankPlayers(rows))}
      />
      <div className="usapl-vegas-roster-fields">
        {players.map((player, index) => (
          <div key={`player-${index}`} className="usapl-vegas-roster-field">
            <label
              className="usapl-vegas-roster-field-title"
              htmlFor={`vegas-roster-player-${index}`}
            >
              Player {index + 1}
            </label>
            <div className="usapl-vegas-roster-field-row">
              <input
                id={`vegas-roster-player-${index}`}
                type="text"
                value={player.name}
                disabled={busy}
                autoComplete="off"
                autoCapitalize="words"
                onChange={(event) => setName(index, event.target.value)}
                onBlur={(event) => setName(index, event.target.value)}
              />
              <button
                type="button"
                className="usapl-btn-secondary"
                disabled={busy || players.length <= 1}
                onClick={() => removePlayer(index)}
              >
                Remove
              </button>
            </div>
            <div className="usapl-vegas-roster-disciplines">
              <div className="usapl-vegas-roster-discipline">
                <label
                  className="usapl-vegas-roster-core"
                  htmlFor={`vegas-roster-8-${index}`}
                >
                  <input
                    id={`vegas-roster-8-${index}`}
                    type="checkbox"
                    checked={Boolean(player.eightBall)}
                    disabled={busy}
                    onChange={(event) => patchPlayer(index, { eightBall: event.target.checked })}
                  />
                  <span>8-ball eligible</span>
                </label>
                <label
                  className={`usapl-vegas-roster-core is-core${player.eightBall ? '' : ' is-disabled'}`}
                  htmlFor={`vegas-roster-core-8-${index}`}
                >
                  <input
                    id={`vegas-roster-core-8-${index}`}
                    type="checkbox"
                    checked={Boolean(player.coreEightBall)}
                    disabled={busy || !player.eightBall}
                    onChange={(event) => patchPlayer(index, { coreEightBall: event.target.checked })}
                  />
                  <span>8-ball core</span>
                </label>
              </div>
              <div className="usapl-vegas-roster-discipline">
                <label
                  className="usapl-vegas-roster-core"
                  htmlFor={`vegas-roster-10-${index}`}
                >
                  <input
                    id={`vegas-roster-10-${index}`}
                    type="checkbox"
                    checked={Boolean(player.tenBall)}
                    disabled={busy}
                    onChange={(event) => patchPlayer(index, { tenBall: event.target.checked })}
                  />
                  <span>10-ball eligible</span>
                </label>
                <label
                  className={`usapl-vegas-roster-core is-core${player.tenBall ? '' : ' is-disabled'}`}
                  htmlFor={`vegas-roster-core-10-${index}`}
                >
                  <input
                    id={`vegas-roster-core-10-${index}`}
                    type="checkbox"
                    checked={Boolean(player.coreTenBall)}
                    disabled={busy || !player.tenBall}
                    onChange={(event) => patchPlayer(index, { coreTenBall: event.target.checked })}
                  />
                  <span>10-ball core</span>
                </label>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="usapl-actions">
        <button type="button" className="usapl-btn-secondary" disabled={busy} onClick={addPlayer}>
          Add player
        </button>
      </div>
      <label className="usapl-vegas-roster-notes-label" htmlFor="vegas-roster-notes">
        Notes (optional)
      </label>
      <textarea
        id="vegas-roster-notes"
        rows={3}
        value={notes}
        disabled={busy}
        onChange={(event) => setNotes(event.target.value)}
      />
      {error ? <p className="usapl-note">{error}</p> : null}
      <button
        id={`${formId}-clear`}
        type="button"
        className="usapl-vegas-roster-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onClick={clear}
      />
    </form>
  );
}

export function UsaplVegasRosterEditFooter({
  formId = VEGAS_ROSTER_FORM_ID,
  roster,
  busy = false,
  onCancel,
}) {
  return (
    <>
      <button type="submit" form={formId} className="usapl-btn" disabled={busy}>
        Save roster
      </button>
      {roster?.players?.length ? (
        <button
          type="button"
          className="usapl-btn-secondary"
          disabled={busy}
          onClick={() => document.getElementById(`${formId}-clear`)?.click()}
        >
          Clear roster
        </button>
      ) : null}
      <button type="button" className="usapl-btn-secondary" disabled={busy} onClick={onCancel}>
        Cancel
      </button>
    </>
  );
}
