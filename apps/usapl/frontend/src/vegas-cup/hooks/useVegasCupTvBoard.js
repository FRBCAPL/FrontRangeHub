import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@shared/config/supabase.js';
import { USAPL_TENANT_ID } from '../../data/usaplConstants.js';
import { deriveTournament } from '../engine/vcEngine.js';
import { fetchPublicBoard, subscribeBoardChanges } from '../services/vcPublicBoard.js';

/** Only used while the live connection is down, so a board never sits on stale results. */
export const OFFLINE_REFRESH_MS = 15000;

/**
 * Loads the public board, then reloads only when the director saves a change
 * (broadcast), on reconnect, and when the tab becomes visible again.
 */
export function useVegasCupTvBoard(eventId) {
  const [board, setBoard] = useState(undefined);
  const [error, setError] = useState('');
  const [lastOk, setLastOk] = useState(0);
  const boardRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let running = false;
    let again = false;
    let fallback = null;
    boardRef.current = null;

    async function refresh() {
      if (running) { again = true; return; }
      running = true;
      try {
        const res = await fetchPublicBoard(supabase, { eventId, tenantId: USAPL_TENANT_ID, known: boardRef.current });
        if (cancelled) return;
        if (res.board !== boardRef.current) {
          boardRef.current = res.board;
          setBoard(res.board);
        }
        setError('');
        setLastOk(Date.now());
      } catch (err) {
        if (!cancelled) setError(String(err?.message || err));
      } finally {
        running = false;
        if (again && !cancelled) { again = false; refresh(); }
      }
    }

    function setLive(live) {
      clearInterval(fallback);
      fallback = live ? null : setInterval(refresh, OFFLINE_REFRESH_MS);
      if (live) refresh();
    }

    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    refresh();
    const unsubscribe = subscribeBoardChanges(supabase, USAPL_TENANT_ID, { onChange: refresh, onLive: setLive });
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearInterval(fallback);
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [eventId]);

  const view = useMemo(() => {
    if (!board) return null;
    try { return deriveTournament(board.state); } catch { return null; }
  }, [board]);

  return { board, view, error, lastOk };
}

/** Keeps the TV screen from sleeping while the board is open (where supported). */
export function useScreenWakeLock() {
  useEffect(() => {
    let lock = null;
    const request = async () => {
      try { if (navigator.wakeLock && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen'); } catch { /* unsupported or denied */ }
    };
    request();
    document.addEventListener('visibilitychange', request);
    return () => {
      document.removeEventListener('visibilitychange', request);
      lock?.release?.().catch(() => {});
    };
  }, []);
}
