import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@shared/config/supabase.js';
import { USAPL_TENANT_ID } from '../../data/usaplConstants.js';
import { deriveTournament } from '../engine/vcEngine.js';
import { fetchPublicBoard } from '../services/vcPublicBoard.js';

export const TV_REFRESH_MS = 5000;

/** Polls the public board; keeps showing the last good board through outages. */
export function useVegasCupTvBoard(eventId) {
  const [board, setBoard] = useState(undefined);
  const [error, setError] = useState('');
  const [lastOk, setLastOk] = useState(0);
  const boardRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let timer = null;
    boardRef.current = null;
    async function tick() {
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
        if (!cancelled) timer = setTimeout(tick, TV_REFRESH_MS);
      }
    }
    tick();
    return () => { cancelled = true; clearTimeout(timer); };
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
