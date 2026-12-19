import React, { useState } from 'react';
import { deleteUsaplSignup } from '../../services/usaplSubmissions.js';

export default function UsaplInboxSignupRemove({ signup, title, onDone }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const run = async () => {
    setBusy(true);
    setMessage('');
    try {
      await deleteUsaplSignup(signup.id);
      onDone();
    } catch (err) {
      setMessage(err?.message || 'Could not remove that signup.');
      setBusy(false);
    }
  };

  return (
    <div style={{ marginTop: 12 }}>
      {confirming ? (
        <>
          <p className="usapl-note">Remove {title}? This cannot be undone.</p>
          <div className="usapl-actions" style={{ marginTop: 8 }}>
            <button className="usapl-btn" type="button" disabled={busy} onClick={run}>
              {busy ? 'Removing…' : 'Remove signup'}
            </button>
            <button className="usapl-btn-secondary" type="button" disabled={busy} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        </>
      ) : (
        <button className="usapl-btn-secondary" type="button" onClick={() => setConfirming(true)}>
          Remove
        </button>
      )}
      {message ? <div className="usapl-error" style={{ marginTop: 8 }}>{message}</div> : null}
    </div>
  );
}
