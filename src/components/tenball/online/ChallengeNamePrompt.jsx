import React, { useState } from 'react';
import lobbyStyles from './OnlinePrivateLobby.module.css';
import styles from './ChallengeTable.module.css';

/** Shared with lobby chat so a guest's name follows them around Play Pool. */
export const GUEST_NAME_KEY = 'frph-play-pool-chat-name';
const MAX_NAME = 24;

export function readGuestName() {
  try {
    return localStorage.getItem(GUEST_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function saveGuestName(name) {
  try { localStorage.setItem(GUEST_NAME_KEY, name); } catch { /* private mode */ }
}

/** "What should we call you?" — shown to guests before they join a challenge table line. */
export default function ChallengeNamePrompt({ initialName = '', onSubmit, onCancel }) {
  const [name, setName] = useState(() => initialName.slice(0, MAX_NAME));
  const trimmed = name.trim();
  const submit = (e) => {
    e.preventDefault();
    if (trimmed) onSubmit(trimmed);
  };
  return (
    <div className={styles.promptOverlay} role="dialog" aria-modal="true" aria-label="Choose a display name">
      <form className={styles.prompt} onSubmit={submit}>
        <h3>What should we call you?</h3>
        <p>This name shows on the table and in the line.</p>
        <input
          className={styles.nameInput}
          value={name}
          maxLength={MAX_NAME}
          autoFocus
          placeholder="Your name"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
        />
        <div className={styles.promptActions}>
          <button type="submit" className={lobbyStyles.primaryBtn} disabled={!trimmed}>Join the line</button>
          <button type="button" className={lobbyStyles.leaveBtn} onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
