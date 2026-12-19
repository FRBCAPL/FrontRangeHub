import React, { useState } from 'react';
import { applyUsaplSignupToDuezy } from '../../services/usaplDuezyApply.js';

export default function UsaplInboxSignupDuezyButton({ signup, onDone }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  if (signup.kind !== 'full_team' || !String(signup.team_name || '').trim()) return null;

  const run = async () => {
    setBusy(true);
    setMessage('');
    try {
      await applyUsaplSignupToDuezy(signup.id);
      setConfirming(false);
      onDone();
    } catch (err) {
      setMessage(err?.message || 'Could not update Duezy.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ marginTop: 12 }}>
      {confirming ? (
        <>
          <p className="usapl-note">
            This changes names on {signup.team_name} in Duezy. The team must already exist there.
            Weekly payments and dues totals stay as they are.
          </p>
          <div className="usapl-actions" style={{ marginTop: 8 }}>
            <button className="usapl-btn" type="button" disabled={busy} onClick={run}>
              {busy ? 'Updating Duezy…' : 'Confirm Duezy update'}
            </button>
            <button className="usapl-btn-secondary" type="button" disabled={busy} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        </>
      ) : (
        <button className="usapl-btn" type="button" onClick={() => setConfirming(true)}>
          Save names in Duezy
        </button>
      )}
      {message ? <div className="usapl-error" style={{ marginTop: 8 }}>{message}</div> : null}
    </div>
  );
}
