/**
 * Mount remote online runtime for SimplePoolGame (mirrors useSessionEngineHost shape).
 * Local createSessionMatchRuntime path stays untouched when enabled=false.
 */
import { useEffect, useRef } from 'react';
import { createRemoteOnlineRuntime } from './createRemoteOnlineRuntime.js';

/**
 * @param {object} args
 * @param {boolean} args.enabled
 * @param {object|null} args.onlineRemote  { client, seat, initialSnapshot, initialTable, room }
 * @param {(fn: (prev: object) => object) => void} args.setGameState
 * @param {() => object} [args.getPresentationHost]
 * @param {(result: object) => void} [args.onCommandRejected]
 */
export function useRemoteOnlineHost({
  enabled,
  onlineRemote = null,
  setGameState,
  getPresentationHost,
  onCommandRejected = null
}) {
  const runtimeRef = useRef(null);
  const hostRef = useRef(getPresentationHost);
  const rejectRef = useRef(onCommandRejected);
  hostRef.current = getPresentationHost;
  rejectRef.current = onCommandRejected;

  useEffect(() => {
    if (!enabled || !onlineRemote?.client) {
      runtimeRef.current = null;
      return undefined;
    }

    let cancelled = false;
    const seats = onlineRemote.room?.seats || [];
    const names = {
      1: seats.find((s) => Number(s.seat) === 1)?.displayName || 'Player 1',
      2: seats.find((s) => Number(s.seat) === 2)?.displayName || 'Player 2'
    };
    const runtime = createRemoteOnlineRuntime({
      client: onlineRemote.client,
      seat: onlineRemote.seat,
      spectator: Boolean(onlineRemote.spectator),
      initialSnapshot: onlineRemote.initialSnapshot || null,
      initialTable: onlineRemote.initialTable || null,
      names,
      getPresentationHost: () => {
        if (typeof hostRef.current === 'function') return hostRef.current();
        return hostRef.current || {};
      },
      setGameState,
      onCommandRejected: (result) => {
        if (cancelled) return;
        if (typeof rejectRef.current === 'function') rejectRef.current(result);
      }
    });

    if (!cancelled) runtimeRef.current = runtime;

    return () => {
      cancelled = true;
      if (runtimeRef.current === runtime) runtimeRef.current = null;
      try {
        runtime.dispose();
      } catch {
        /* ignore */
      }
    };
  }, [
    enabled,
    onlineRemote?.client,
    onlineRemote?.seat,
    onlineRemote?.spectator,
    // Seed once on mount — later updates arrive via WS subscription on the client.
    setGameState
  ]);

  return runtimeRef;
}
