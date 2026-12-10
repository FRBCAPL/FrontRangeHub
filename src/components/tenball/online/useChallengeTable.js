/**
 * Personal state at a public challenge table: my line ticket, call-up, and
 * "get back in line?" offer. Table-wide state (line, streak, last result)
 * arrives on room.challenge via the lobby's room updates.
 */
import { useCallback, useEffect, useState } from 'react';
import { friendlyPlayPoolMpError } from './mpConfig.js';

const EMPTY = { ticket: null, called: null, rejoinDeadline: null };

export default function useChallengeTable({ client, enabled, displayName }) {
  const [personal, setPersonal] = useState(EMPTY);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(null);

  useEffect(() => {
    if (!enabled) setPersonal(EMPTY);
  }, [enabled]);

  useEffect(() => {
    if (!client?.subscribe || !enabled) return undefined;
    return client.subscribe((msg) => {
      switch (msg?.type) {
        case 'challenge.personal':
          setPersonal({
            ticket: msg.ticket || null,
            called: msg.called || null,
            rejoinDeadline: msg.rejoinDeadline || null
          });
          break;
        case 'challenge.ticket':
          setPersonal((p) => ({ ...p, ticket: msg.ticket || null, rejoinDeadline: null }));
          break;
        case 'challenge.called':
          setPersonal((p) => ({ ...p, called: { deadline: msg.deadline, seat: msg.seat } }));
          break;
        case 'challenge.skipped':
          setPersonal((p) => ({ ...p, ticket: null, called: null }));
          setNotice('You missed your call-up, so the next player was called. Join the line again any time.');
          break;
        case 'challenge.rejoin_offer':
          setPersonal((p) => ({ ...p, rejoinDeadline: msg.deadline }));
          break;
        case 'room.joined':
          if (msg.spectator === false) setPersonal(EMPTY);
          break;
        case 'challenge.result':
          setPending(null);
          if (!msg.ok && msg.reason) setError(friendlyPlayPoolMpError(new Error(msg.reason)));
          break;
        default:
          break;
      }
    });
  }, [client, enabled]);

  const act = useCallback(async (type, extra = {}) => {
    if (!client) return;
    setError(null);
    setNotice(null);
    setPending(type);
    try {
      await client.sendReliable({ type, displayName, ...extra });
    } catch (err) {
      setPending(null);
      setError(friendlyPlayPoolMpError(err));
    }
  }, [client, displayName]);

  return {
    ...personal,
    inLine: Boolean(personal.ticket),
    notice,
    error,
    pending,
    clearError: () => setError(null),
    joinLine: (name) => act('challenge.join_line', name ? { displayName: name } : {}),
    startMatch: () => act('challenge.start'),
    leaveLine: () => act('challenge.leave_line'),
    accept: () => {
      setPersonal((p) => ({ ...p, called: null }));
      return act('challenge.accept');
    },
    rejoin: () => {
      setPersonal((p) => ({ ...p, rejoinDeadline: null }));
      return act('challenge.rejoin');
    },
    declineRejoin: () => setPersonal((p) => ({ ...p, rejoinDeadline: null })),
    leaveSeat: () => act('challenge.leave_seat')
  };
}
