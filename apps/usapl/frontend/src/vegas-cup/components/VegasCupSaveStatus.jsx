import React, { useRef, useState } from 'react';
import { backupFileName, buildBackup, parseBackup } from '../services/vcBackup.js';

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function VegasCupSaveStatus({ eventId, row, state, sync, onRetry, onReload, onRestore }) {
  const fileRef = useRef(null);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  if (!sync) return null;

  let tone = 'saved';
  let text = `Saved · revision ${sync.revision}${sync.lastSavedAt ? ` · ${new Date(sync.lastSavedAt).toLocaleTimeString()}` : ''}`;
  if (sync.stale) {
    tone = 'stale';
    text = 'This event was changed in another window or device. Reload before making changes.';
  } else if (sync.dirty) {
    tone = 'unsaved';
    text = `${sync.saving ? 'Saving…' : 'NOT SAVED'} · ${sync.unsavedCount} change(s) kept on this computer${sync.offline ? ' · offline, retrying' : ''}${sync.error && !sync.offline ? ` · ${sync.error}` : ''}`;
  }

  function backup() {
    const text = JSON.stringify(buildBackup({ eventId, name: row?.name, revision: sync.revision, state }), null, 1);
    download(backupFileName(row?.name, sync.revision), text);
  }

  async function chooseFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const parsed = parseBackup(await file.text(), eventId);
    setError(parsed.error || '');
    setPending(parsed.backup ? parsed : null);
  }

  return (
    <div className={`vc-save vc-save--${tone}`} role="status">
      <span className="vc-save-text">{text}</span>
      <span className="vc-save-actions">
        {sync.stale ? <button type="button" className="usapl-btn" onClick={onReload}>Reload</button> : null}
        {sync.dirty && !sync.stale ? <button type="button" className="usapl-btn-secondary" onClick={onRetry}>Retry save now</button> : null}
        <button type="button" className="usapl-btn-secondary" onClick={backup}>Download backup</button>
        <button type="button" className="usapl-btn-secondary" onClick={() => fileRef.current?.click()}>Restore from backup</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={chooseFile} />
      </span>
      {error ? <p className="usapl-error">{error}</p> : null}
      {pending ? (
        <div className="vc-restore">
          <p>
            <strong>Restore this backup?</strong> Revision {pending.summary.revision}, exported{' '}
            {new Date(pending.summary.exportedAt).toLocaleString()}, {pending.summary.teams} teams,{' '}
            {pending.summary.results} recorded result(s). Last action: {pending.summary.lastAction || '—'}.
          </p>
          {pending.summary.revision < sync.revision ? (
            <p className="usapl-error">
              This backup is older than the current event (revision {sync.revision}). Restoring replaces newer results.
            </p>
          ) : null}
          <button type="button" className="usapl-btn" onClick={() => { onRestore(pending.backup.state); setPending(null); }}>
            Restore (saves as a new revision)
          </button>
          <button type="button" className="usapl-btn-secondary" onClick={() => setPending(null)}>Cancel</button>
        </div>
      ) : null}
    </div>
  );
}
