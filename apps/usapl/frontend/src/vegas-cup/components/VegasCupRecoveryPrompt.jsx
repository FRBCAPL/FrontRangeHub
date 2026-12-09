import React from 'react';
import { buildBackup, backupFileName } from '../services/vcBackup.js';

export default function VegasCupRecoveryPrompt({ recovery, row, onRestore, onDismiss }) {
  if (!recovery) return null;
  const local = recovery.local;
  const lastAction = local.state?.history?.at(-1)?.text || '—';

  function downloadLocal() {
    const text = JSON.stringify(buildBackup({ eventId: row.id, name: row.name, revision: local.baseRevision, state: local.state }), null, 1);
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `unsaved-${backupFileName(row.name, local.baseRevision)}`;
    a.click();
  }

  if (recovery.kind === 'local-newer') {
    return (
      <div className="vc-alert vc-alert--warn">
        <p>
          <strong>Unsaved changes were found on this computer</strong> from an earlier session (last action: {lastAction}).
          They were never confirmed by the server.
        </p>
        <button type="button" className="usapl-btn" onClick={() => onRestore(local.state)}>Restore and save them</button>
        <button type="button" className="usapl-btn-secondary" onClick={onDismiss}>Discard and use the saved event</button>
      </div>
    );
  }
  return (
    <div className="vc-alert vc-alert--danger">
      <p>
        <strong>This computer has unsaved changes, but the event was saved elsewhere since then.</strong> The saved
        server copy is shown. Download the local copy if you need to compare (last local action: {lastAction}).
      </p>
      <button type="button" className="usapl-btn-secondary" onClick={downloadLocal}>Download local copy</button>
      <button type="button" className="usapl-btn-secondary" onClick={onDismiss}>Dismiss</button>
    </div>
  );
}
