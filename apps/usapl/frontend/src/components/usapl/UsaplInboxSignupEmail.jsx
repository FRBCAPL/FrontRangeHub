import React, { useMemo, useState } from 'react';
import {
  USAPL_SIGNUP_EMAIL_NEXT,
  USAPL_SIGNUP_EMAIL_RECEIVED,
  USAPL_SIGNUP_EMAIL_WRITE,
  usaplSignupEmailDraft,
  usaplSignupEmailRecipients,
} from '../../data/usaplSignupEmails.js';
import { sendUsaplSignupEmail } from '../../services/usaplSignupEmail.js';

const BUTTONS = [
  { id: USAPL_SIGNUP_EMAIL_RECEIVED, label: 'Email: signup received' },
  { id: USAPL_SIGNUP_EMAIL_NEXT, label: 'Email: next steps' },
  { id: USAPL_SIGNUP_EMAIL_WRITE, label: 'Write an email' },
];

export default function UsaplInboxSignupEmail({ signup, divisions }) {
  const recipients = useMemo(() => usaplSignupEmailRecipients(signup), [signup]);
  const [draftKind, setDraftKind] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const open = (kind) => {
    const draft = usaplSignupEmailDraft(kind, signup, divisions);
    setDraftKind(kind);
    setSubject(draft.subject);
    setMessage(draft.message);
    setSelected(recipients.map((row) => row.email));
    setNote('');
    setError('');
  };

  const toggle = (email) => {
    setSelected((current) => (
      current.includes(email) ? current.filter((item) => item !== email) : [...current, email]
    ));
  };

  const send = async () => {
    if (!selected.length) {
      setError('Choose who should get this email.');
      return;
    }
    if (!subject.trim() || !message.trim()) {
      setError('Subject and message are required.');
      return;
    }
    setBusy(true);
    setError('');
    setNote('');
    const failed = [];
    try {
      for (const email of selected) {
        try {
          await sendUsaplSignupEmail({ to: email, subject: subject.trim(), message: message.trim() });
        } catch (err) {
          failed.push(`${email}: ${err?.message || 'send failed'}`);
        }
      }
      if (failed.length) setError(failed.join(' '));
      else {
        setNote(`Email sent to ${selected.join(', ')}.`);
        setDraftKind('');
      }
    } finally {
      setBusy(false);
    }
  };

  if (!recipients.length) return null;

  return (
    <div className="usapl-inbox-email">
      <div className="usapl-actions">
        {BUTTONS.map((button) => (
          <button
            key={button.id}
            type="button"
            className={button.id === USAPL_SIGNUP_EMAIL_RECEIVED ? 'usapl-btn' : 'usapl-btn-secondary'}
            onClick={() => open(button.id)}
          >
            {button.label}
          </button>
        ))}
      </div>
      {draftKind ? (
        <div className="usapl-inbox-email-draft">
          {recipients.length > 1 ? (
            <div className="usapl-inbox-email-to">
              {recipients.map((row) => (
                <label key={row.email}>
                  <input
                    type="checkbox"
                    checked={selected.includes(row.email)}
                    onChange={() => toggle(row.email)}
                  />
                  {row.name} · {row.email}
                </label>
              ))}
            </div>
          ) : (
            <p className="usapl-meta">To {recipients[0].name} · {recipients[0].email}</p>
          )}
          <label>
            Subject
            <input value={subject} onChange={(event) => setSubject(event.target.value)} />
          </label>
          <label>
            Message
            <textarea rows={8} value={message} onChange={(event) => setMessage(event.target.value)} />
          </label>
          <div className="usapl-actions">
            <button className="usapl-btn" type="button" disabled={busy} onClick={send}>
              {busy ? 'Sending…' : 'Send email'}
            </button>
            <button className="usapl-btn-secondary" type="button" disabled={busy} onClick={() => setDraftKind('')}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {note ? <p className="usapl-note">{note}</p> : null}
      {error ? <div className="usapl-error">{error}</div> : null}
    </div>
  );
}
