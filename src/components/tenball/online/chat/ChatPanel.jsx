import React, { useEffect, useRef, useState } from 'react';
import styles from './Chat.module.css';

export const QUICK_CHAT_OPTIONS = [
  { id: 'nice_shot', label: 'Nice shot!' },
  { id: 'good_game', label: 'Good game' },
  { id: 'unlucky', label: 'Unlucky' },
  { id: 'thinking', label: 'Thinking…' },
  { id: 'thumbs_up', label: '👍' },
  { id: 'fire', label: '🔥' },
  { id: 'ha', label: '😂' },
  { id: 'wow', label: '😮' }
];

const ROLE_TAG = { player: 'Player', member: 'Player', watcher: 'Watcher', guest: 'Guest' };
const ROLE_STYLE = { member: 'player' };

/** Message list + quick chat + input. Shared by table and lobby chat. */
export default function ChatPanel({
  chat,
  displayName,
  showQuick = false,
  canSend = true,
  cantSendHint = '',
  emptyText = 'No messages yet — say hi.',
  className = ''
}) {
  const [draft, setDraft] = useState('');
  const listRef = useRef(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.messages.length]);

  const submit = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !canSend) return;
    const ok = await chat.send(text, displayName);
    if (ok) setDraft('');
  };

  return (
    <div className={`${styles.panel} ${className}`}>
      <ul className={styles.list} ref={listRef} aria-live="polite">
        {chat.messages.length === 0 && <li className={styles.empty}>{emptyText}</li>}
        {chat.messages.map((m) => (
          <li key={m.id} className={m.quick ? styles.msgQuick : styles.msg}>
            <span className={styles.name}>{m.name}</span>
            {ROLE_TAG[m.role] && <span className={styles[`role_${ROLE_STYLE[m.role] || m.role}`] || styles.role}>{ROLE_TAG[m.role]}</span>}
            <span className={styles.text}>{m.text}</span>
          </li>
        ))}
      </ul>
      {chat.error && <p className={styles.error}>{chat.error}</p>}
      {canSend ? (
        <>
          {showQuick && (
            <div className={styles.quickRow} role="group" aria-label="Quick chat">
              {QUICK_CHAT_OPTIONS.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  className={styles.quickBtn}
                  onClick={() => chat.sendQuick(q.id, displayName)}
                >
                  {q.label}
                </button>
              ))}
            </div>
          )}
          <form className={styles.form} onSubmit={submit}>
            <input
              className={styles.input}
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, 200))}
              maxLength={200}
              placeholder="Type a message"
              aria-label="Chat message"
              onKeyDown={(e) => e.stopPropagation()}
            />
            <button type="submit" className={styles.sendBtn} disabled={!draft.trim()}>Send</button>
          </form>
        </>
      ) : (
        <p className={styles.hint}>{cantSendHint}</p>
      )}
    </div>
  );
}
