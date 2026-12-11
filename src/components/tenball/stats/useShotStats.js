/**
 * Collects per-match shot stats from session events (local) or the MP relay (online).
 * The engine announces a rack win before the winning shot's settlement, so
 * `takeDetails` waits (briefly) until the tracker has seen every rack the UI has.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { createShotStatsTracker } from './shotStatsTracker.js';
import { resolveStatsDiscipline } from './recordFinishedMatch.js';

const WAIT_MS = 3000;
const POLL_MS = 50;

export default function useShotStats({ gameType, enabled = true, onlineClient = null }) {
  const discipline = resolveStatsDiscipline(gameType);
  const tracker = useMemo(() => createShotStatsTracker({ discipline }), [discipline]);
  const racksSeenRef = useRef(0);
  const racksNotedRef = useRef(0);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const onSessionEvent = useCallback((event) => {
    if (!enabledRef.current) return;
    tracker.onEvent(event);
    const terminal = event?.type === 'settlement-committed' && event.payload?.gameTerminal;
    if (terminal) racksSeenRef.current += 1;
  }, [tracker]);

  useEffect(() => {
    if (!onlineClient?.subscribe) return undefined;
    return onlineClient.subscribe((msg) => {
      if (msg?.type === 'session.event' && msg.event) onSessionEvent(msg.event);
    });
  }, [onlineClient, onSessionEvent]);

  const reset = useCallback(() => {
    tracker.reset();
    racksSeenRef.current = 0;
    racksNotedRef.current = 0;
  }, [tracker]);

  /** Call once per rack the UI treats as finished. */
  const noteRackEnd = useCallback(() => {
    racksNotedRef.current += 1;
  }, []);

  /** Stats for `seat` once the tracker has caught up, then starts fresh for the next match. */
  const takeDetails = useCallback(async (seat) => {
    const started = Date.now();
    while (racksSeenRef.current < racksNotedRef.current && Date.now() - started < WAIT_MS) {
      await new Promise((r) => setTimeout(r, POLL_MS));
    }
    const details = racksSeenRef.current > 0 ? tracker.summary(seat) : null;
    reset();
    return details;
  }, [tracker, reset]);

  return { onSessionEvent, noteRackEnd, takeDetails, reset };
}
