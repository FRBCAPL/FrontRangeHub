/**
 * Launcher feed of spectator-enabled online games in progress (play-pool-mp GET /rooms/live).
 * Best-effort: any network / cold-start failure just means "no live games shown".
 */
import { useEffect, useState } from 'react';
import { getPlayPoolMpHttpUrl, isPlayPoolMpMisconfiguredForHost } from './mpConfig.js';

const POLL_MS = 30000;
const FETCH_TIMEOUT_MS = 8000;

export async function fetchLiveGames() {
  const http = getPlayPoolMpHttpUrl();
  if (!http || isPlayPoolMpMisconfiguredForHost()) return [];
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS) : null;
  try {
    const res = await fetch(`${http}/rooms/live`, { cache: 'no-store', signal: ctrl?.signal });
    if (!res.ok) return [];
    const json = await res.json().catch(() => null);
    return Array.isArray(json?.games) ? json.games : [];
  } catch {
    return [];
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** @returns {Record<string, object[]>} live games keyed by discipline id */
export default function usePlayPoolLiveGames({ enabled = true } = {}) {
  const [byDiscipline, setByDiscipline] = useState({});

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    let timer = null;

    const load = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const games = await fetchLiveGames();
      if (cancelled) return;
      const next = {};
      for (const g of games) {
        if (!g?.roomId || !g.discipline) continue;
        (next[g.discipline] ||= []).push(g);
      }
      setByDiscipline(next);
    };

    void load();
    timer = setInterval(load, POLL_MS);
    const onVisible = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled]);

  return byDiscipline;
}
