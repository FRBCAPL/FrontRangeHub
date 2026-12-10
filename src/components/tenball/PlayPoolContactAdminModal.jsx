/**
 * Play Pool → admin message (same inbox pipeline as Ladder Contact Admin).
 */
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BACKEND_URL } from '@shared/config/config.js';
import useBackClose from '@shared/hooks/useBackClose.js';
import styles from './PlayPoolContactAdminModal.module.css';

const MESSAGE_TYPE = 'play_pool_feedback';

function readUnifiedUser() {
  try {
    const raw = localStorage.getItem('unifiedUserData');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function PlayPoolContactAdminModal({ isOpen, onClose }) {
  useBackClose(Boolean(isOpen), onClose);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const user = readUnifiedUser();
  const signedIn = Boolean(user?.email || user?.firstName);

  useEffect(() => {
    if (!isOpen) return undefined;
    setSubject('');
    setMessage('');
    setGuestName('');
    setGuestEmail('');
    setSending(false);
    setSent(false);
    setError('');
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSend = async (e) => {
    e?.preventDefault?.();
    if (!subject.trim() || !message.trim()) {
      setError('Please fill in both subject and message.');
      return;
    }
    if (!signedIn && !guestEmail.trim()) {
      setError('Add an email so we can follow up, or sign in first.');
      return;
    }

    setSending(true);
    setError('');
    try {
      const fromName = signedIn
        ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Play Pool user'
        : (guestName.trim() || 'Play Pool guest');
      const fromEmail = signedIn
        ? (user.email || 'unknown@email.com')
        : guestEmail.trim();

      const response = await fetch(`${BACKEND_URL}/api/ladder/admin-messages/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: `[Play Pool] ${subject.trim()}`,
          message: message.trim(),
          from: fromName,
          fromEmail,
          type: MESSAGE_TYPE
        })
      });

      if (!response.ok) {
        let detail = 'Failed to send message';
        try {
          const body = await response.json();
          detail = body.message || body.error || detail;
        } catch {
          /* ignore */
        }
        throw new Error(detail);
      }

      setSent(true);
      setSubject('');
      setMessage('');
      window.setTimeout(() => {
        setSent(false);
        onClose?.();
      }, 2200);
    } catch (err) {
      setError(err?.message || 'Failed to send message. Please try again.');
    } finally {
      setSending(false);
    }
  };

  return createPortal(
    <div
      className={styles.backdrop}
      role="presentation"
      onClick={onClose}
    >
      <div
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="play-pool-contact-title"
        onClick={(ev) => ev.stopPropagation()}
      >
        <header className={styles.head}>
          <h2 id="play-pool-contact-title">Message admin</h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        {sent ? (
          <p className={styles.success}>
            Got it — thanks for the note. We’ll take a look.
          </p>
        ) : (
          <form className={styles.form} onSubmit={handleSend}>
            <p className={styles.lead}>
              Spot a quirk, bug, or rough edge in Play Pool? Send a short note and it lands in the admin inbox.
            </p>

            {!signedIn && (
              <>
                <label className={styles.field}>
                  Name <span className={styles.optional}>(optional)</span>
                  <input
                    value={guestName}
                    onChange={(ev) => setGuestName(ev.target.value.slice(0, 80))}
                    maxLength={80}
                    autoComplete="name"
                  />
                </label>
                <label className={styles.field}>
                  Email
                  <input
                    type="email"
                    value={guestEmail}
                    onChange={(ev) => setGuestEmail(ev.target.value.slice(0, 120))}
                    maxLength={120}
                    autoComplete="email"
                    required
                  />
                </label>
              </>
            )}

            <label className={styles.field}>
              Subject
              <input
                value={subject}
                onChange={(ev) => setSubject(ev.target.value.slice(0, 120))}
                maxLength={120}
                placeholder="e.g. Straight Pool online — seat 2 black screen"
                required
              />
            </label>

            <label className={styles.field}>
              Message
              <textarea
                value={message}
                onChange={(ev) => setMessage(ev.target.value.slice(0, 2000))}
                maxLength={2000}
                rows={5}
                placeholder="What happened, which game mode, and anything that helps us reproduce it…"
                required
              />
            </label>

            {error && <p className={styles.error}>{error}</p>}

            <div className={styles.actions}>
              <button type="button" className={styles.secondary} onClick={onClose} disabled={sending}>
                Cancel
              </button>
              <button type="submit" className={styles.primary} disabled={sending}>
                {sending ? 'Sending…' : 'Send message'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
