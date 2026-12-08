/**
 * Lightweight gameplay monitor for SimplePoolGame.
 * Never throws into UI; skip replay / disabled mounts.
 */
import { useEffect, useRef } from 'react';
import {
  GAME_EIGHT,
  GAME_NINE,
  GAME_ONE_POCKET,
  GAME_STRAIGHT,
  GAME_TEN
} from '../gameRules.js';
import { getPlayPoolVisitorId } from './playPoolPageVisits.js';
import { createPlaySessionId, upsertPlayPoolPlaySession } from './playPoolPlaySessions.js';

const HEARTBEAT_MS = 30_000;

function resolveDiscipline(gameType) {
  const raw = String(gameType || '').toLowerCase();
  if (raw === GAME_EIGHT || raw.includes('eight')) return 'eightball';
  if (raw === GAME_NINE || raw.includes('nine')) return 'nineball';
  if (raw === GAME_ONE_POCKET || raw.includes('onepocket') || raw.includes('one-pocket')) {
    return 'onepocket';
  }
  if (raw === GAME_STRAIGHT || raw.includes('straight')) return 'straightpool';
  if (raw === GAME_TEN || raw.includes('ten')) return 'tenball';
  return null;
}

function resolveMode({ online, vsComputer, lessonOn }) {
  if (lessonOn) return 'tutorial';
  if (online) return 'online_private';
  if (vsComputer) return 'solo_cpu';
  return 'local_h2h';
}

function resolveMatchFormat(match) {
  const format = match || {};
  if (format.type === 'race') return `race-${format.to || format.raceTo || '?'}`;
  if (format.type === 'bestof') return `bestof-${format.of || format.bestOf || '?'}`;
  return 'single';
}

/**
 * @param {object} opts
 * @param {boolean} [opts.enabled=true]
 * @param {boolean} [opts.replayMode]
 * @param {string} opts.gameType
 * @param {boolean} opts.vsComputer
 * @param {boolean} opts.online
 * @param {boolean} opts.lessonOn
 * @param {() => object|null} opts.getMatch
 * @param {object|null} opts.statsAccount
 */
export default function usePlayPoolPlayMonitor(opts = {}) {
  const {
    enabled = true,
    replayMode = false,
    gameType,
    vsComputer = false,
    online = false,
    lessonOn = false,
    getMatch = () => null,
    statsAccount = null
  } = opts;

  const active = Boolean(enabled) && !replayMode;
  const stateRef = useRef(null);
  const metaRef = useRef({});
  metaRef.current = {
    gameType,
    vsComputer,
    online,
    lessonOn,
    getMatch,
    userId: statsAccount?.userId || null
  };

  const buildRow = (extra = {}) => {
    const state = stateRef.current;
    if (!state) return null;
    const meta = metaRef.current || {};
    const match = typeof meta.getMatch === 'function' ? meta.getMatch() : null;
    return {
      id: state.id,
      visitorId: state.visitorId,
      discipline: resolveDiscipline(meta.gameType),
      mode: resolveMode({
        online: meta.online,
        vsComputer: meta.vsComputer,
        lessonOn: meta.lessonOn
      }),
      matchFormat: resolveMatchFormat(match),
      lesson: Boolean(meta.lessonOn),
      startedAt: state.startedAt,
      lastSeenAt: new Date().toISOString(),
      endedAt: state.ended ? (extra.endedAt || new Date().toISOString()) : null,
      endReason: state.endReason,
      shotCount: state.shotCount,
      rackCount: state.rackCount,
      matchClinched: state.matchClinched,
      ...extra
    };
  };

  const sync = (extra = {}) => {
    const row = buildRow(extra);
    if (!row) return;
    void upsertPlayPoolPlaySession(row);
  };

  const ensureState = () => {
    if (!active) return null;
    if (stateRef.current) return stateRef.current;
    stateRef.current = {
      id: createPlaySessionId(),
      visitorId: getPlayPoolVisitorId(),
      startedAt: new Date().toISOString(),
      shotCount: 0,
      rackCount: 0,
      matchClinched: false,
      ended: false,
      endReason: null
    };
    return stateRef.current;
  };

  useEffect(() => {
    if (!active) return undefined;
    ensureState();
    sync();

    const beat = () => {
      if (!stateRef.current || stateRef.current.ended) return;
      sync();
    };
    const timer = window.setInterval(beat, HEARTBEAT_MS);

    const onHide = () => {
      if (document.visibilityState === 'hidden' && stateRef.current && !stateRef.current.ended) {
        sync();
      }
    };
    const onUnload = () => {
      if (!stateRef.current || stateRef.current.ended) return;
      stateRef.current.endReason = stateRef.current.endReason || 'unload';
      stateRef.current.ended = true;
      sync({ endedAt: new Date().toISOString() });
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onUnload);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onUnload);
      if (stateRef.current && !stateRef.current.ended) {
        stateRef.current.endReason = stateRef.current.endReason || 'leave';
        stateRef.current.ended = true;
        sync({ endedAt: new Date().toISOString() });
      }
    };
    // One monitor lifetime per table mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const apiRef = useRef({});
  apiRef.current = {
    noteShot() {
      if (!active) return;
      const state = ensureState();
      if (!state || state.ended) return;
      state.shotCount += 1;
      sync();
    },
    noteRack() {
      if (!active) return;
      const state = ensureState();
      if (!state || state.ended) return;
      state.rackCount += 1;
      sync();
    },
    noteMatchClinched() {
      if (!active) return;
      const state = ensureState();
      if (!state) return;
      state.matchClinched = true;
      state.rackCount = Math.max(state.rackCount, 1);
      sync();
    },
    endSession(reason = 'leave') {
      if (!active) return;
      const state = stateRef.current;
      if (!state || state.ended) return;
      state.endReason = String(reason || 'leave').slice(0, 40);
      state.ended = true;
      sync({ endedAt: new Date().toISOString() });
    }
  };

  return {
    noteShot: (...args) => apiRef.current.noteShot?.(...args),
    noteRack: (...args) => apiRef.current.noteRack?.(...args),
    noteMatchClinched: (...args) => apiRef.current.noteMatchClinched?.(...args),
    endSession: (...args) => apiRef.current.endSession?.(...args)
  };
}
