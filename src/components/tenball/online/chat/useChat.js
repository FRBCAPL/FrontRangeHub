/**
 * Chat state for one scope ('table' | 'lobby') on a play-pool-mp client.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

const MAX_KEEP = 100;

const CHAT_ERRORS = {
  'chat-slow-down': 'Slow down a little — try again in a second.',
  'sign-in-required': 'Sign in to chat at public tables.',
  'not-in-room': 'Chat opens once you are at a table.',
  'not-in-lobby': 'Reconnecting to the lobby…',
  'chat-empty': null
};

export default function useChat({ client, scope, open = true }) {
  const [messages, setMessages] = useState([]);
  const [online, setOnline] = useState(null);
  const [people, setPeople] = useState([]);
  const [error, setError] = useState(null);
  const [unread, setUnread] = useState(0);
  const [latest, setLatest] = useState(null);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    if (open) setUnread(0);
  }, [open]);

  useEffect(() => {
    if (!client?.subscribe) return undefined;
    return client.subscribe((msg) => {
      if (msg?.type === 'lobby.presence' && scope === 'lobby') {
        setOnline(Number(msg.online) || 0);
        if (Array.isArray(msg.people)) setPeople(msg.people);
        return;
      }
      if (msg?.scope !== scope) return;
      if (msg.type === 'chat.history') {
        setMessages(Array.isArray(msg.messages) ? msg.messages.slice(-MAX_KEEP) : []);
        if (msg.online != null) setOnline(Number(msg.online) || 0);
        return;
      }
      if (msg.type === 'chat.message' && msg.message) {
        setMessages((prev) => (prev.some((m) => m.id === msg.message.id)
          ? prev
          : [...prev, msg.message].slice(-MAX_KEEP)));
        if (!openRef.current) {
          setUnread((n) => n + 1);
          setLatest(msg.message);
        }
        return;
      }
      if (msg.type === 'chat.error') {
        const text = msg.reason in CHAT_ERRORS ? CHAT_ERRORS[msg.reason] : msg.reason;
        if (text) setError(text);
      }
    });
  }, [client, scope]);

  const post = useCallback(async (payload) => {
    if (!client) return false;
    setError(null);
    try {
      await client.sendReliable({ type: 'chat.send', scope, ...payload });
      return true;
    } catch {
      setError('Not connected — try again in a moment.');
      return false;
    }
  }, [client, scope]);

  const clearLatest = useCallback(() => setLatest(null), []);

  return {
    messages,
    online,
    people,
    error,
    unread,
    latest,
    clearLatest,
    send: (text, displayName) => post({ text, displayName }),
    sendQuick: (quick, displayName) => post({ quick, displayName })
  };
}
