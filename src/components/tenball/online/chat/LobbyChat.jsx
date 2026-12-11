import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FaComments } from 'react-icons/fa';
import { createMpClient } from '../createMpClient.js';
import { friendlyPlayPoolMpError } from '../mpConfig.js';
import { getPlayPoolMpDevIdentity, getPlayPoolMpToken } from '../mpIdentity.js';
import { GUEST_NAME_KEY } from '../ChallengeNamePrompt.jsx';
import ChatPanel from './ChatPanel.jsx';
import useChat from './useChat.js';
import styles from './Chat.module.css';

const NAME_KEY = GUEST_NAME_KEY;

function storedName() {
  try {
    return localStorage.getItem(NAME_KEY) || '';
  } catch {
    return '';
  }
}

/** Live connection while the lobby panel is open (keeps the match server asleep otherwise). */
function LobbyChatBody({ accountName }) {
  const identity = useMemo(() => getPlayPoolMpDevIdentity(), []);
  const [client, setClient] = useState(null);
  const [status, setStatus] = useState('connecting');
  const [guestName, setGuestName] = useState(() => storedName() || identity.displayName);
  const displayName = accountName || guestName;
  const chat = useChat({ client, scope: 'lobby', open: true });
  const displayNameRef = useRef(displayName);
  displayNameRef.current = displayName;

  useEffect(() => {
    let c;
    try {
      c = createMpClient({
        token: identity.token,
        getToken: () => getPlayPoolMpToken(identity.token),
        onStatus: (s) => {
          if (s === 'ws-ready') {
            setStatus('ready');
            // Re-join after every (re)connect — the lobby is not a room subscription.
            try { c.send({ type: 'lobby.join', displayName: displayNameRef.current }); } catch { /* next connect */ }
          } else if (s === 'ws-reconnecting' || s === 'mp-waking') {
            setStatus((prev) => (prev === 'ready' ? 'reconnecting' : prev));
          }
        }
      });
    } catch (err) {
      setStatus(friendlyPlayPoolMpError(err));
      return undefined;
    }
    setClient(c);
    c.connectWs().catch((err) => setStatus(friendlyPlayPoolMpError(err)));
    return () => {
      try { c.send({ type: 'lobby.leave' }); } catch { /* closing anyway */ }
      c.close();
      setClient(null);
    };
  }, [identity.token]);

  const saveName = (value) => {
    const next = value.slice(0, 40);
    setGuestName(next);
    try { localStorage.setItem(NAME_KEY, next); } catch { /* private mode */ }
  };

  const ready = status === 'ready';
  return (
    <div className={styles.lobbyBody}>
      <div className={styles.lobbyMeta}>
        <span>
          {ready
            ? `${chat.online ?? 1} here now`
            : status === 'connecting'
              ? 'Connecting… (the match server may take a moment to wake)'
              : status === 'reconnecting' ? 'Reconnecting…' : status}
        </span>
        {!accountName && (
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
        displayName={displayName.trim() || identity.displayName}
        canSend={ready}
        cantSendHint="Connecting to chat…"
        emptyText="Quiet in here — say hi, or ask who wants a game."
      />
    </div>
  );
}

/** Open/close button; `inline` matches the account bar's pill buttons. */
export function LobbyChatToggle({ open, onToggle, inline = false }) {
  return (
    <button
      type="button"
      className={`${styles.lobbyToggle} ${inline ? styles.lobbyToggleInline : ''}`}
      onClick={onToggle}
      aria-expanded={open}
    >
      <FaComments aria-hidden="true" />
      {open ? 'Hide lobby chat' : 'Lobby chat'}
    </button>
  );
}

/** Chat panel only — render it where the conversation should appear. */
export function LobbyChatPanel({ accountName = '' }) {
  return (
    <div className={styles.lobby}>
      <LobbyChatBody accountName={String(accountName || '').trim()} />
    </div>
  );
}

/** Play Pool lobby chat on the launcher: one room for everyone, guests included. */
export default function LobbyChat({ accountName = '' }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.lobby}>
      <LobbyChatToggle open={open} onToggle={() => setOpen((v) => !v)} />
      {open && <LobbyChatBody accountName={String(accountName || '').trim()} />}
    </div>
  );
}
