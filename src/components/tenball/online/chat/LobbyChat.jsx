import React, { useState } from 'react';
import { FaComments } from 'react-icons/fa';
import ChatPanel from './ChatPanel.jsx';
import LobbyPeople from './LobbyPeople.jsx';
import { useLobbyChat, useLobbyViewing } from './LobbyChatContext.jsx';
import styles from './Chat.module.css';

/** Lobby status line, guest name field and messages (reads the page-level lobby connection). */
export function LobbyChatView() {
  const lobby = useLobbyChat();
  if (!lobby) return null;
  const { chat, status, ready, isGuest, guestName, saveName, displayName } = lobby;
  return (
    <>
      <div className={styles.lobbyMeta}>
        {ready
          ? <LobbyPeople online={chat.online} people={chat.people} selfName={displayName} />
          : (
            <span>
              {status === 'connecting'
                ? 'Connecting… (the match server may take a moment to wake)'
                : status === 'reconnecting' ? 'Reconnecting…' : status}
            </span>
          )}
        {isGuest && (
          <label>
            Name{' '}
            <input
              className={styles.nameInput}
              value={guestName}
              onChange={(e) => saveName(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              maxLength={40}
              aria-label="Your chat name"
            />
          </label>
        )}
      </div>
      <ChatPanel
        chat={chat}
        displayName={displayName}
        canSend={ready}
        cantSendHint="Connecting to chat…"
        emptyText="Quiet in here — say hi, or ask who wants a game."
      />
    </>
  );
}

/** Open/close button; `inline` matches the account bar's pill buttons. */
export function LobbyChatToggle({ open, onToggle, inline = false }) {
  const unread = useLobbyChat()?.chat.unread || 0;
  return (
    <button
      type="button"
      className={`${styles.lobbyToggle} ${inline ? styles.lobbyToggleInline : ''}`}
      onClick={onToggle}
      aria-expanded={open}
    >
      <FaComments aria-hidden="true" />
      {open ? 'Hide lobby chat' : 'Lobby chat'}
      {!open && unread > 0 && <span className={styles.badge}>{unread}</span>}
    </button>
  );
}

/** Chat panel only — render it where the conversation should appear. */
export function LobbyChatPanel() {
  useLobbyViewing(true);
  if (!useLobbyChat()) return null;
  return (
    <div className={styles.lobby}>
      <div className={styles.lobbyBody}>
        <LobbyChatView />
      </div>
    </div>
  );
}

/** Toggle + panel together. */
export default function LobbyChat() {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.lobby}>
      <LobbyChatToggle open={open} onToggle={() => setOpen((v) => !v)} />
      {open && <LobbyChatPanel />}
    </div>
  );
}
