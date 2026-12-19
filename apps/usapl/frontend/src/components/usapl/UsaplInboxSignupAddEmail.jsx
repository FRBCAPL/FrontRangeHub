import React, { useState } from 'react';
import { usaplPersonName } from '../../data/usaplContact.js';
import {
  usaplSignupEmailLooksValid,
  usaplSignupEmailRecipients,
} from '../../data/usaplSignupEmails.js';
import { updateUsaplSignupCaptain } from '../../services/usaplSubmissions.js';

export default function UsaplInboxSignupAddEmail({ signup, onDone }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const who = usaplPersonName(signup?.captain) || 'this signup';

  if (usaplSignupEmailRecipients(signup).length) return null;

  const save = async () => {
    const next = email.trim();
    if (!usaplSignupEmailLooksValid(next)) {
      setError('Enter an email address.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await updateUsaplSignupCaptain(signup.id, { ...(signup.captain || {}), email: next });
      setOpen(false);
      setEmail('');
      await onDone?.();
    } catch (err) {
      setError(err?.message || 'Could not save that email.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="usapl-inbox-email">
      {!open ? (
        <div className="usapl-actions">
          <button className="usapl-btn-secondary" type="button" onClick={() => { setOpen(true); setError(''); }}>
            Add email
          </button>
        </div>
      ) : (
        <div className="usapl-inbox-email-draft">
          <label>
            Email for {who}
            <input
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
            />
          </label>
          <div className="usapl-actions">
            <button className="usapl-btn" type="button" disabled={busy} onClick={save}>
              {busy ? 'Saving…' : 'Save email'}
            </button>
            <button
              className="usapl-btn-secondary"
              type="button"
              disabled={busy}
              onClick={() => { setOpen(false); setEmail(''); setError(''); }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {error ? <div className="usapl-error">{error}</div> : null}
    </div>
  );
}
