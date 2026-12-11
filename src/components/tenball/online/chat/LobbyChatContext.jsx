import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createMpClient } from '../createMpClient.js';
import { friendlyPlayPoolMpError } from '../mpConfig.js';
import { getPlayPoolMpDevIdentity, getPlayPoolMpToken } from '../mpIdentity.js';
import { GUEST_NAME_KEY } from '../ChallengeNamePrompt.jsx';
import useChat from './useChat.js';

const LobbyChatContext = createContext(null);

function storedName() {
  try {
    return localStorage.getItem(GUEST_NAME_KEY) || '';
  } catch {
    return '';
  }
}

/**
 * One lobby chat connection for the whole Play Pool page: joins on mount and stays
 * connected across the launcher, offline games and online games.
 * Keep `children` stable — chat updates only re-render components that read the context.
 */
export function LobbyChatProvider({ accountName = '', children }) {
  const identity = useMemo(() => getPlayPoolMpDevIdentity(), []);
  const [client, setClient] = useState(null);
  const [status, setStatus] = useState('connecting');
  const [guestName, setGuestName] = useState(() => storedName() || identity.displayName);
  const [viewers, setViewers] = useState(() => new Set());
  const account = String(accountName || '').trim();
  const signedIn = Boolean(account);
  const displayName = (account || guestName).trim() || identity.displayName;
  const chat = useChat({ client, scope: 'lobby', open: viewers.size > 0 });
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
    // Reconnect on sign-in/out so the server re-reads the token (player vs guest tag).
  }, [identity.token, signedIn]);

  // Typing a guest name re-joins (debounced) so the "who's here" list shows the new name.
  const joinedNameRef = useRef(null);
  useEffect(() => {
    if (status !== 'ready' || !client) return undefined;
    if (joinedNameRef.current === null) {
      joinedNameRef.current = displayName;
      return undefined;
    }
    if (joinedNameRef.current === displayName) return undefined;
    const t = setTimeout(() => {
      joinedNameRef.current = displayName;
      try { client.send({ type: 'lobby.join', displayName }); } catch { /* next connect re-joins */ }
    }, 700);
    return () => clearTimeout(t);
  }, [client, status, displayName]);

  const saveName = useCallback((value) => {
    const next = String(value || '').slice(0, 40);
    setGuestName(next);
    try { localStorage.setItem(GUEST_NAME_KEY, next); } catch { /* private mode */ }
  }, []);

  /** A visible lobby view counts as "reading" — messages there don't add to unread. */
  const setViewing = useCallback((id, on) => {
    setViewers((prev) => {
      if (prev.has(id) === on) return prev;
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const value = useMemo(() => ({
    chat,
    status,
    ready: status === 'ready',
    displayName,
    guestName,
    isGuest: !account,
    saveName,
    setViewing
  }), [chat, status, displayName, guestName, account, saveName, setViewing]);

  return <LobbyChatContext.Provider value={value}>{children}</LobbyChatContext.Provider>;
}

/** Lobby chat state, or null outside a LobbyChatProvider. */
export function useLobbyChat() {
  return useContext(LobbyChatContext);
}

/** Mark the lobby as being read while `active` (clears and suppresses unread). */
export function useLobbyViewing(active) {
  const setViewing = useContext(LobbyChatContext)?.setViewing;
  const idRef = useRef(null);
  if (!idRef.current) idRef.current = Symbol('lobby-view');
  useEffect(() => {
    if (!active || !setViewing) return undefined;
    const id = idRef.current;
    setViewing(id, true);
    return () => setViewing(id, false);
  }, [active, setViewing]);
}
