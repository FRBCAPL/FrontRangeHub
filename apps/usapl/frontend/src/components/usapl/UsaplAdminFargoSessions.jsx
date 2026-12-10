import React, { useState } from 'react';
import UsaplAdminFargoManualSession from './UsaplAdminFargoManualSession.jsx';
import UsaplAdminFargoSessionTeams from './UsaplAdminFargoSessionTeams.jsx';

function savedText(saved) {
  if (!saved) return 'Not saved yet';
  const when = saved.savedAt ? new Date(saved.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '';
  return `Saved ${when} · ${saved.teams.length} teams`;
}

/** Step 1: save each FargoRate session's players + weeks. */
export default function UsaplAdminFargoSessions({ state }) {
  const { divisions, sessions, latestNumber, loading, error, busyNumber, saveSession, removeSession, reload } = state;
  const [message, setMessage] = useState('');
  const [savingAll, setSavingAll] = useState(false);
  const [viewing, setViewing] = useState(null);
  const busy = savingAll || busyNumber != null;

  const run = async (fn, done) => {
    setMessage('');
    try {
      await fn();
      setMessage(done);
    } catch (err) {
      setMessage(err?.message || 'Something went wrong.');
    }
  };

  const saveAll = async () => {
    setSavingAll(true);
    await run(async () => {
      for (const s of sessions.filter((x) => x.eight || x.ten)) await saveSession(s);
    }, 'All sessions saved.');
    setSavingAll(false);
  };

  const remove = (s) => {
    if (!window.confirm(`Delete the saved data for ${s.label}?`)) return;
    run(() => removeSession(s.number), `${s.label} deleted.`);
  };

  return (
    <section className="usapl-fargo-step">
      <h3>Step 1 · Save each session from FargoRate</h3>
      <p className="usapl-meta">Saves every team&apos;s players and weeks played. Re-save a session any time to refresh it.</p>
      {loading ? <p className="usapl-meta">Loading sessions…</p> : null}
      {error ? (
        <p className="usapl-note">
          {error} <button type="button" className="usapl-btn-secondary" onClick={reload}>Try again</button>
        </p>
      ) : null}
      <ul className="usapl-fargo-sessions">
        {sessions.map((s) => (
          <li key={s.number} className={s.saved ? 'is-saved' : ''}>
            <div className="usapl-fargo-session-name">
              <strong>{s.label}</strong>
              {s.number === latestNumber ? <span className="usapl-fargo-latest">Most recent</span> : null}
              <span className="usapl-meta">
                {[s.eight?.name, s.ten?.name].filter(Boolean).join(' + ') || 'No longer on FargoRate'}
              </span>
            </div>
            <span className={`usapl-fargo-status${s.saved ? ' is-posted' : ''}`}>
              {s.saved ? '✓ ' : ''}{savedText(s.saved)}
            </span>
            <div className="usapl-fargo-session-actions">
              {s.eight || s.ten ? (
                <button type="button" className="usapl-btn-secondary" disabled={busy} onClick={() => run(() => saveSession(s), `${s.label} saved.`)}>
                  {busyNumber === s.number ? 'Saving…' : s.saved ? 'Re-save' : 'Save'}
                </button>
              ) : null}
              {s.saved ? (
                <button type="button" className="usapl-btn-secondary" onClick={() => setViewing(viewing === s.number ? null : s.number)}>
                  {viewing === s.number ? 'Hide teams' : 'View teams'}
                </button>
              ) : null}
              {s.saved ? (
                <button type="button" className="usapl-btn-secondary" disabled={busy} onClick={() => remove(s)}>Delete</button>
              ) : null}
            </div>
            {viewing === s.number && s.saved ? (
              <div className="usapl-fargo-session-view">
                <UsaplAdminFargoSessionTeams session={s.saved} isLatest={s.number === latestNumber} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {sessions.length ? (
        <div className="usapl-actions">
          <button type="button" className="usapl-btn" disabled={busy || loading} onClick={saveAll}>
            {savingAll ? 'Saving sessions…' : 'Save all sessions'}
          </button>
        </div>
      ) : null}
      {message ? <p className="usapl-note">{message}</p> : null}
      {!loading && !divisions.length ? (
        <p className="usapl-note">
          FargoRate&apos;s division list didn&apos;t load. Redeploy the usapl-fargo-rosters function in Supabase, then press Try again.
        </p>
      ) : null}
      <UsaplAdminFargoManualSession
        divisions={divisions}
        busy={busy}
        onSave={(s) => run(() => saveSession(s), `${s.label} saved.`)}
      />
    </section>
  );
}
