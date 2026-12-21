import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GAME_EIGHT, GAME_NINE, GAME_ONE_POCKET, GAME_STRAIGHT, GAME_TEN } from '../gameRules';
import { DEFAULT_MATCH, matchLabel } from '../matchFormat';

const PUBLIC_TABLE_MATCH = { type: 'single', length: 1, breakRule: 'winner' };
import {
  friendlyPlayPoolMpError,
  getPlayPoolMpHttpUrl,
  isPlayPoolMpMisconfiguredForHost
} from './mpConfig.js';
import { consumeGuestIdentityChangeNotice, getPlayPoolMpDevIdentity, getPlayPoolMpToken } from './mpIdentity.js';
import { createMpClient } from './createMpClient.js';
import useChallengeTable from './useChallengeTable.js';
import useChat from './chat/useChat.js';
import TableChat from './chat/TableChat.jsx';
import ChatDock from './chat/ChatDock.jsx';
import useFitToViewport from './useFitToViewport.js';
import useCenterLiveTable from './useCenterLiveTable.js';
import ChallengeNamePrompt, { readGuestName, saveGuestName } from './ChallengeNamePrompt.jsx';
import {
  ChallengePrompts,
  ChallengeStrip,
  ChallengeTablePanel,
  TableModePicker
} from './ChallengeTableParts.jsx';
import SimplePoolGame from '../SimplePoolGame.jsx';
import OnlineCoinFlip from './OnlineCoinFlip.jsx';
import OnlineMatchFormatFields from './OnlineMatchFormatFields.jsx';
import OnlineTableErrorBoundary from './OnlineTableErrorBoundary.jsx';
import OpponentAwayBanner, { awaySeatsFor } from './OpponentAwayBanner.jsx';
import OnlineForfeitResult from './OnlineForfeitResult.jsx';
import { clearActiveOnlineRoom, readActiveOnlineRoom, saveActiveOnlineRoom } from './onlineActiveRoom.js';
import LeaveGameConfirmModal from '../LeaveGameConfirmModal.jsx';
import { recordFinishedPlayPoolMatch } from '../stats/recordFinishedMatch.js';
import OnlineWaitingRoom from './OnlineWaitingRoom.jsx';
import usePrivateMatchPause from './usePrivateMatchPause.js';
import { PrivateMatchPauseDialog, SavedPrivateMatchList } from './PrivateMatchPauseUi.jsx';
import {
  AllowSpectatorsToggle,
  SpectatorWaiting,
  spectatorCountLabel
} from './OnlineSpectatorParts.jsx';
import TipManager from '../TipManager.jsx';
import eightBallImg from '../../../assets/8ball.svg';
import nineBallImg from '../../../assets/ball9.svg';
import tenBallImg from '../../../assets/tenball.svg';
import onePocketImg from '../../../assets/ball1.svg';
import straightPoolImg from '../../../assets/ball14.svg';
import styles from './OnlinePrivateLobby.module.css';

const DISCIPLINES = [
  { id: GAME_EIGHT, label: '8-Ball', icon: eightBallImg },
  { id: GAME_NINE, label: '9-Ball', icon: nineBallImg },
  { id: GAME_TEN, label: '10-Ball', icon: tenBallImg },
  { id: GAME_ONE_POCKET, label: 'One Pocket', icon: onePocketImg },
  { id: GAME_STRAIGHT, label: 'Straight Pool', icon: straightPoolImg }
];

const WIDE_QUERY = '(min-width: 1101px)';

/** Matches the SimplePoolGame side-dock breakpoint. */
function useWideScreen() {
  const [wide, setWide] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(WIDE_QUERY).matches
  );
  useEffect(() => {
    const mq = window.matchMedia(WIDE_QUERY);
    const onChange = () => setWide(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return wide;
}

function disciplineLabel(id) {
  return DISCIPLINES.find((d) => d.id === id)?.label || 'Pool';
}

/**
 * Online lobby + live table once the server match is playing.
 */
export default function OnlinePrivateLobby({
  onBack,
  initialDiscipline = GAME_NINE,
  preferredDisplayName = '',
  statsAccount = null,
  /** Rendered behind the setup modal (e.g. the launcher) — not shown at the live table. */
  backdrop = null,
  /** (inMatch: boolean) — true during coin flip / live play. */
  onLiveChange,
  /** Open straight into read-only spectator mode for this room. */
  watchRoomId = null
}) {
  const identity = useMemo(() => getPlayPoolMpDevIdentity(), []);
  const clientRef = useRef(null);
  // After a refresh, re-subscribe to the private table this tab was seated at.
  const roomIdRef = useRef(watchRoomId ? null : (readActiveOnlineRoom()?.roomId || null));
  /** Set while seated in a live private match: unmounting sends match.leave (forfeit). */
  const privateExitRef = useRef(null);
  const [client, setClient] = useState(null);
  const [discipline, setDiscipline] = useState(initialDiscipline || GAME_NINE);
  const [matchFormat, setMatchFormat] = useState(DEFAULT_MATCH);
  const [formatInvalid, setFormatInvalid] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [allowSpectators, setAllowSpectators] = useState(false);
  /** 'private' (code invite) | 'public' (challenge table, winner stays). */
  const [tableMode, setTableMode] = useState('private');
  // Challenge tables default to one game, winner breaks (still editable before creating).
  const changeTableMode = useCallback((mode) => {
    setTableMode(mode);
    setMatchFormat(mode === 'public' ? PUBLIC_TABLE_MATCH : DEFAULT_MATCH);
  }, []);
  /** From the server hello — signed-in players get a verified `sb_` id. */
  const [myUserId, setMyUserId] = useState(null);
  const [verified, setVerified] = useState(false);
  /** Read on unmount to give up a public seat / line spot right away. */
  const publicExitRef = useRef(null);
  /** Routes save-and-pause messages from the server to the pause hook below. */
  const pauseMessageRef = useRef(null);
  /** Read-only viewer opened from the launcher's "Watch live game" (no seat). */
  const [spectator, setSpectator] = useState(false);
  const spectatorRef = useRef(false);
  const watchRoomIdRef = useRef(null);
  const [displayName, setDisplayName] = useState(
    () => String(preferredDisplayName || '').trim() || identity.displayName
  );

  useEffect(() => {
    const preferred = String(preferredDisplayName || '').trim();
    if (!preferred) return;
    setDisplayName((prev) => {
      const current = String(prev || '').trim();
      if (!current || current === identity.displayName) return preferred;
      return prev;
    });
  }, [preferredDisplayName, identity.displayName]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [room, setRoom] = useState(null);
  const [seat, setSeat] = useState(null);
  const [snapshot, setSnapshot] = useState(null);
  const [table, setTable] = useState(null);
  const [status, setStatus] = useState('idle');
  /** Which code was just copied: 'invite' | 'watch' | null. */
  const [copied, setCopied] = useState(null);
  const connected = status === 'ws-ready';
  const connecting = !connected && !error && !isPlayPoolMpMisconfiguredForHost()
    && ['idle', 'mp-waking', 'ws-open', 'ws-reconnecting'].includes(status);
  const [slowConnect, setSlowConnect] = useState(false);

  useEffect(() => {
    if (!connecting) {
      setSlowConnect(false);
      return undefined;
    }
    const t = window.setTimeout(() => setSlowConnect(true), 4000);
    return () => window.clearTimeout(t);
  }, [connecting]);

  const onMatchFormatChange = useCallback(({ match, invalid }) => {
    setMatchFormat(match || DEFAULT_MATCH);
    setFormatInvalid(Boolean(invalid));
  }, []);

  useEffect(() => {
    if (roomIdRef.current || room?.roomId || snapshot?.discipline) return;
    setDiscipline(initialDiscipline || GAME_NINE);
  }, [initialDiscipline, room, snapshot]);

  useEffect(() => {
    const notice = consumeGuestIdentityChangeNotice();
    if (notice) setError(notice);
    const onIdentityChange = () => {
      const message = consumeGuestIdentityChangeNotice();
      if (message) setError(message);
    };
    window.addEventListener('play-pool-guest-identity-changed', onIdentityChange);
    return () => window.removeEventListener('play-pool-guest-identity-changed', onIdentityChange);
  }, []);

  useEffect(() => {
    let client;
    let cancelled = false;
    try {
      client = createMpClient({
        token: identity.token,
        getToken: () => getPlayPoolMpToken(identity.token),
        onStatus: (s) => {
          if (!cancelled) setStatus(s);
        },
        onMessage: (msg) => {
          if (cancelled) return;
          const acceptTable = (next) => {
            if (!next?.cueBall) return;
            setTable((prev) => {
              const nextCount = Array.isArray(next.balls) ? next.balls.length : 0;
              const prevCount = Array.isArray(prev?.balls) ? prev.balls.length : 0;
              // Never drop a full rack for an empty/partial update (unmounts the table UI).
              if (nextCount > 0 || prevCount === 0) return next;
              return { ...prev, cueBall: next.cueBall };
            });
          };
          pauseMessageRef.current?.(msg);
          if (msg.type === 'hello') {
            setMyUserId(msg.userId || null);
            setVerified(Boolean(msg.verified));
            return;
          }
          if (msg.type === 'match.forfeit') {
            if (msg.room) setRoom(msg.room);
            return;
          }
          if (msg.type === 'error' && msg.reason === 'not-a-seat' && roomIdRef.current) {
            leaveTableRef.current?.();
            setError(friendlyPlayPoolMpError(new Error('not-a-seat')));
            return;
          }
          if (msg.type === 'room.closed') {
            leaveTableRef.current?.();
            setError(msg.reason === 'finished-rematch-window-ended'
              ? 'This finished table expired after its rematch window. Create a new table to play again.'
              : msg.reason === 'match-abandoned' || msg.reason === 'waiting-room-inactive'
                ? 'This table expired because it was inactive.'
                : 'The table closed — everyone left.');
            return;
          }
          if (msg.type === 'match.terminated') {
            setError('The match ended because a shot could not be recovered. No winner was recorded.');
            return;
          }
          if (msg.type === 'error' && msg.reason === 'client-refresh-required') {
            setError('Refresh Play Pool to reconnect with the updated match server.');
            return;
          }
          if (msg.type === 'error' && msg.reason === 'room-not-found' && roomIdRef.current) {
            // Server restarted (tables live in memory) — don't leave a ghost table on screen.
            leaveTableRef.current?.();
            setError('That table is gone (the game server restarted). Create a new table to keep playing.');
            return;
          }
          if (msg.type === 'room.joined' && msg.spectator === false && spectatorRef.current) {
            // Challenge table: called up from the line and seated.
            spectatorRef.current = false;
            watchRoomIdRef.current = null;
            setSpectator(false);
            if (msg.room?.roomId) {
              roomIdRef.current = msg.room.roomId;
              clientRef.current?.setActiveRoomId?.(msg.room.roomId);
            }
          }
          if (msg.type === 'room.joined' && msg.spectator && msg.rotation && msg.room?.roomId) {
            // Challenge table: lost and rotated off — keep watching the same table.
            spectatorRef.current = true;
            watchRoomIdRef.current = msg.room.roomId;
            clientRef.current?.markWatching?.(msg.room.roomId);
            setSeat(null);
          }
          if (msg.rotation) {
            setSnapshot(null);
            setTable(null);
          }
          if (msg.type === 'room.joined' || msg.type === 'room.state') {
            if (msg.room) {
              // setActiveRoomId only when id changes — same id must not re-subscribe
              // (that looped room.joined and flashed seat names).
              if (roomIdRef.current !== msg.room.roomId) {
                roomIdRef.current = msg.room.roomId;
                // Spectators reconnect via room.watch, never room.subscribe.
                if (!spectatorRef.current) {
                  clientRef.current?.setActiveRoomId?.(msg.room.roomId);
                }
              }
              setRoom(msg.room);
            }
            if (msg.type === 'room.joined' && msg.spectator) setSpectator(true);
            if (msg.seat != null) setSeat(msg.seat);
            // Rematch / coin flip: drop finished-table so lobby leaves "playing".
            // Do NOT treat missing snapshot on ambient room.state as a wipe — that
            // broadcast often omits snapshot/table and would unmount a live seat.
            if (msg.rematch || msg.room?.status === 'coin_flip') {
              setSnapshot(null);
              setTable(null);
            } else {
              if (msg.snapshot) setSnapshot(msg.snapshot);
              if (msg.table) acceptTable(msg.table);
            }
          }
          if (msg.type === 'rematch.accepted') {
            if (msg.room) {
              setRoom(msg.room);
              roomIdRef.current = msg.room.roomId;
            } else {
              setRoom((prev) => (prev ? { ...prev, status: 'coin_flip' } : prev));
            }
            setSnapshot(null);
            setTable(null);
          }
          if (msg.type === 'match.started') {
            if (msg.room) {
              setRoom(msg.room);
              roomIdRef.current = msg.room.roomId;
            } else {
              setRoom((prev) => (prev ? { ...prev, status: 'playing' } : prev));
            }
            if (msg.snapshot) setSnapshot(msg.snapshot);
            if (msg.table) acceptTable(msg.table);
          }
          if (msg.type === 'shot.began' || msg.type === 'shot.settled' || msg.type === 'session.update') {
            if (msg.snapshot) setSnapshot(msg.snapshot);
            if (msg.table) acceptTable(msg.table);
          }
          if (msg.type === 'error') {
            if (msg.reason === 'spectator-read-only') return;
            if (msg.reason === 'watch-not-found' && spectatorRef.current) {
              spectatorRef.current = false;
              watchRoomIdRef.current = null;
              clientRef.current?.stopWatching?.();
              setSpectator(false);
            }
            setError(friendlyPlayPoolMpError(new Error(msg.reason || 'server-error')));
          }
        }
      });
    } catch (err) {
      setError(friendlyPlayPoolMpError(err));
      return undefined;
    }
    clientRef.current = client;
    setClient(client);

    // Live site with localhost MP URL cannot connect — skip the WS attempt.
    if (isPlayPoolMpMisconfiguredForHost()) {
      setError(friendlyPlayPoolMpError(new Error('ws-closed-before-hello')));
      return () => {
        cancelled = true;
        client.close();
        clientRef.current = null;
        setClient(null);
      };
    }

    (async () => {
      try {
        await client.connectWs();
        if (cancelled) return;
        if (roomIdRef.current) {
          client.setActiveRoomId?.(roomIdRef.current);
          client.send({ type: 'room.subscribe', roomId: roomIdRef.current });
        }
      } catch (err) {
        if (!cancelled) setError(friendlyPlayPoolMpError(err));
      }
    })();

    return () => {
      cancelled = true;
      const exit = publicExitRef.current;
      const privateExit = privateExitRef.current;
      // A match both players agreed to save is left without a forfeit.
      const savedExit = pausedExitRef.current;
      try {
        if (exit === 'seat') client.send({ type: 'challenge.leave_seat' });
        else if (exit === 'line') client.send({ type: 'challenge.leave_line' });
        else if (privateExit && !savedExit) client.send({ type: 'match.leave' });
      } catch {
        /* socket close starts the server grace timer instead */
      }
      if (privateExit && !savedExit) privateExit.recordLoss?.();
      // Leaving the online screen in-app (not a refresh) ends the seat for this tab.
      clearActiveOnlineRoom();
      client.close();
      clientRef.current = null;
      setClient(null);
    };
  }, [identity.token]);

  const ensureWs = async () => {
    const client = clientRef.current;
    if (!client) throw new Error('client-missing');
    if (roomIdRef.current) {
      client.setActiveRoomId?.(roomIdRef.current);
    }
    if (!client.isConnected()) {
      await client.connectWs();
      if (roomIdRef.current) {
        client.send({ type: 'room.subscribe', roomId: roomIdRef.current });
      }
    }
    return client;
  };

  // Only on explicit Copy tap — never auto-copy (avoids clipboard permission prompts).
  const copyInvite = useCallback(async (code, which = 'invite') => {
    const text = String(code || '').trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      // Denied / unavailable — room is fine; user can still read the code on screen.
      setCopied(null);
    }
  }, []);

  const createRoom = async () => {
    if (formatInvalid) {
      setError('Fix match format before creating a table.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const client = await ensureWs();
      const created = await client.createRoom({
        discipline,
        matchFormat: matchFormat || DEFAULT_MATCH,
        displayName: displayName || identity.displayName,
        allowSpectators,
        mode: tableMode
      });
      roomIdRef.current = created.room.roomId;
      client.setActiveRoomId?.(created.room.roomId);
      setRoom(created.room);
      setSeat(1);
      client.send({ type: 'room.subscribe', roomId: created.room.roomId });
    } catch (err) {
      setError(friendlyPlayPoolMpError(err));
    } finally {
      setBusy(false);
    }
  };

  const joinRoom = async () => {
    setBusy(true);
    setError(null);
    try {
      const client = await ensureWs();
      const joined = await client.joinRoom({
        code: String(joinCode || '').trim().toUpperCase(),
        displayName: displayName || identity.displayName
      });
      roomIdRef.current = joined.room.roomId;
      client.setActiveRoomId?.(joined.room.roomId);
      setRoom(joined.room);
      setSeat(joined.seat);
      client.send({ type: 'room.subscribe', roomId: joined.room.roomId });
    } catch (err) {
      setError(friendlyPlayPoolMpError(err));
    } finally {
      setBusy(false);
    }
  };

  const watchedClientRef = useRef(null);
  useEffect(() => {
    if (!client || !watchRoomId) return;
    // Per client instance — StrictMode / reconnect may hand us a fresh client.
    if (watchedClientRef.current === client && watchRoomIdRef.current === watchRoomId) return;
    watchedClientRef.current = client;
    spectatorRef.current = true;
    watchRoomIdRef.current = watchRoomId;
    roomIdRef.current = null;
    setSpectator(true);
    setError(null);
    client.watchRoom(watchRoomId).catch((err) => {
      spectatorRef.current = false;
      watchRoomIdRef.current = null;
      setSpectator(false);
      setError(friendlyPlayPoolMpError(err));
    });
  }, [client, watchRoomId]);

  const toggleReady = async () => {
    if (!room?.roomId) return;
    setBusy(true);
    setError(null);
    try {
      const client = await ensureWs();
      const me = room.seats?.find((s) => s.userId === (myUserId || identity.userId));
      client.send({ type: 'room.ready', ready: !me?.ready });
    } catch (err) {
      setError(friendlyPlayPoolMpError(err));
    } finally {
      setBusy(false);
    }
  };

  const leaveTable = () => {
    roomIdRef.current = null;
    clearActiveOnlineRoom();
    setRoom(null);
    setSeat(null);
    setSnapshot(null);
    setTable(null);
    setCopied(null);
    setError(null);
    try {
      if (spectatorRef.current) clientRef.current?.stopWatching?.();
      else clientRef.current?.setActiveRoomId?.(null);
    } catch {
      /* isolate */
    }
    spectatorRef.current = false;
    watchRoomIdRef.current = null;
    setSpectator(false);
  };
  const leaveTableRef = useRef(leaveTable);
  leaveTableRef.current = leaveTable;

  const isPublic = room?.mode === 'public';
  const ctCore = useChallengeTable({
    client,
    enabled: Boolean(client),
    displayName: displayName || identity.displayName
  });
  // Guests (no account name) pick a display name before joining a challenge line.
  const [namePromptOpen, setNamePromptOpen] = useState(false);
  const guestNeedsName = !String(preferredDisplayName || '').trim()
    && (!String(displayName || '').trim() || displayName === identity.displayName);
  const ct = {
    ...ctCore,
    joinLine: () => (guestNeedsName ? setNamePromptOpen(true) : ctCore.joinLine())
  };
  const submitGuestName = (name) => {
    setDisplayName(name);
    saveGuestName(name);
    setNamePromptOpen(false);
    ctCore.joinLine(name);
  };
  publicExitRef.current = !isPublic ? null
    : (!spectator && seat != null) ? 'seat'
      : (ct.inLine || ct.called) ? 'line' : null;
  // Leaving a public table goes back to the launcher (the unmount gives up the seat / spot).
  const leavePublicTable = () => onBack?.();

  const coinFlip = room?.status === 'coin_flip';
  // Prefer room.status — a leftover game_complete snapshot must not keep the table mounted.
  const forfeit = room?.forfeit || null;
  const playing = !coinFlip && !forfeit && (room?.status === 'playing' || Boolean(snapshot?.lifecycle));
  const tableReady = Boolean(table?.cueBall) && Array.isArray(table?.balls) && table.balls.length > 0;
  const mpUrl = getPlayPoolMpHttpUrl();
  const mpMisconfigured = isPlayPoolMpMisconfiguredForHost();
  const readyCount = (room?.seats || []).filter((s) => s.userId && s.ready).length;
  const playerNames = {
    1: room?.seats?.find((s) => Number(s.seat) === 1)?.displayName || 'Player 1',
    2: room?.seats?.find((s) => Number(s.seat) === 2)?.displayName || 'Player 2'
  };
  const roomDiscipline = room?.discipline || discipline;
  // Spectators can leave freely — no "Leave this game?" confirm.
  const inMatch = Boolean(client && !spectator && (coinFlip || playing));
  const bannerPrefix = spectator
    ? <>Watching · {playerNames[1]} vs {playerNames[2]}</>
    : isPublic
      ? <>Challenge table · Player {seat}</>
      : <>Online · code <strong>{room?.code}</strong> · Player {seat}</>;
  const watchers = spectatorCountLabel(room);
  const awaySeats = playing ? awaySeatsFor(room, { seat, spectator }) : [];
  const awayBanner = awaySeats.length > 0 ? (
    <OpponentAwayBanner
      key={awaySeats.map((s) => s.seat).join('-')}
      names={awaySeats.map((s) => s.displayName || playerNames[s.seat] || `Player ${s.seat}`)}
      isPublic={isPublic}
      spectator={spectator}
      reconnectMsLeft={awaySeats.find((s) => s.reconnectMsLeft != null)?.reconnectMsLeft ?? null}
    />
  ) : null;

  // Same "series still open" rule the server uses before treating a leave as a forfeit.
  const seriesOpen = Boolean(snapshot)
    && !snapshot.match?.complete
    && snapshot.lifecycle !== 'match_complete'
    && !((room?.matchFormat?.type || 'single') === 'single' && snapshot.lifecycle === 'game_complete');
  const leaveForfeits = Boolean(!isPublic && !spectator && seat != null && playing && seriesOpen && !room?.paused);
  const pauseUi = usePrivateMatchPause({
    clientRef,
    myUserId: myUserId || identity.userId,
    isPublic,
    spectator,
    onExit: onBack
  });
  pauseMessageRef.current = pauseUi.handleMessage;
  const pausedExitRef = pauseUi.pausedExitRef;
  if (room?.paused) pausedExitRef.current = true;
  const pauseDialog = (
    <PrivateMatchPauseDialog
      dialog={pauseUi.dialog}
      onClose={pauseUi.closeDialog}
      onPublicLeave={() => {
        pauseUi.closeDialog();
        onBack?.();
      }}
      onRequestSave={pauseUi.requestSave}
      onAnswer={pauseUi.answer}
      onLeavePaused={() => {
        pausedExitRef.current = true;
        onBack?.();
      }}
      onCancelResume={pauseUi.cancelResume}
    />
  );
  const pauseNotice = pauseUi.notice ? (
    <p className={styles.note} role="status">
      {pauseUi.notice}
      {' '}
      <button type="button" className={styles.linkish} onClick={() => pauseUi.setNotice('')}>Dismiss</button>
    </p>
  ) : null;
  const forfeitEventId = room?.roomId ? `online:${room.roomId}:forfeit` : null;
  const forfeitStatsArgs = {
    account: statsAccount,
    clientEventId: forfeitEventId,
    gameType: roomDiscipline,
    vsComputer: false,
    online: true,
    mySeat: seat,
    matchFormat: room?.matchFormat || null,
    playerNames
  };
  privateExitRef.current = leaveForfeits
    ? {
      recordLoss: () => {
        if (!statsAccount?.userId) return;
        void recordFinishedPlayPoolMatch({
          ...forfeitStatsArgs,
          winnerSeat: Number(seat) === 1 ? 2 : 1,
          wins: snapshot?.match?.wins || null
        });
      }
    }
    : null;

  useEffect(() => {
    if (spectator || isPublic || seat == null || !room?.roomId) return;
    if (forfeit) clearActiveOnlineRoom();
    else saveActiveOnlineRoom({ roomId: room.roomId, discipline: room.discipline || null });
  }, [room?.roomId, room?.discipline, isPublic, forfeit, seat, spectator]);

  const forfeitRecordedRef = useRef(null);
  useEffect(() => {
    if (!forfeit || spectator || seat == null || !statsAccount?.userId || !forfeitEventId) return;
    if (forfeitRecordedRef.current === forfeitEventId) return;
    forfeitRecordedRef.current = forfeitEventId;
    void recordFinishedPlayPoolMatch({
      ...forfeitStatsArgs,
      winnerSeat: forfeit.winnerSeat,
      wins: forfeit.wins || null
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forfeit, forfeitEventId, seat, spectator, statsAccount?.userId]);

  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const requestLiveLeave = () => {
    if (leaveForfeits) setLeaveConfirmOpen(true);
    else onBack?.();
  };
  const resuming = !spectator && !room && Boolean(roomIdRef.current) && !error;

  const prompts = isPublic ? (
    <>
      <ChallengePrompts ct={ct} room={room} seat={seat} spectator={spectator} />
      {namePromptOpen && (
        <ChallengeNamePrompt
          initialName={readGuestName()}
          onSubmit={submitGuestName}
          onCancel={() => setNamePromptOpen(false)}
        />
      )}
    </>
  ) : null;

  const [tableChatOpen, setTableChatOpen] = useState(false);
  const wideScreen = useWideScreen();
  const atLiveTable = Boolean(client && (coinFlip || playing));
  // Wide screens: chat is docked beside the felt and always visible.
  const chatDocked = wideScreen && playing && tableReady;
  const liveLayoutRef = useRef(null);
  // The live table sizes its felt from this box's height, so it needs one at every width.
  useFitToViewport(liveLayoutRef, {
    enabled: playing && tableReady,
    bottomGap: 8,
    // Soft floor — useFitToViewport will not exceed leftover viewport on phones.
    minHeight: 280,
    refitKey: awaySeats.length
  });
  const liveGameRef = useRef(null);
  useCenterLiveTable(liveGameRef, { enabled: chatDocked });
  const setupEscapeCloses = !room && !atLiveTable;
  useEffect(() => {
    if (!setupEscapeCloses || !onBack) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setupEscapeCloses, onBack]);
  const [chatTab, setChatTab] = useState('table');
  const tableChat = useChat({
    client,
    scope: 'table',
    open: (Boolean(room) && !atLiveTable) || ((tableChatOpen || chatDocked) && chatTab === 'table')
  });
  const chatProps = {
    chat: tableChat,
    displayName: displayName || identity.displayName,
    canSend: !isPublic || verified,
    cantSendHint: 'Sign in on the Play Pool page to chat at public tables.'
  };
  const liveChat = room ? (
    <ChatDock
      table={chatProps}
      open={tableChatOpen}
      onOpenChange={setTableChatOpen}
      tab={chatTab}
      onTabChange={setChatTab}
    />
  ) : null;
  const strip = isPublic
    ? <ChallengeStrip room={room} ct={ct} spectator={spectator} verified={verified} />
    : null;

  useEffect(() => {
    onLiveChange?.(inMatch);
  }, [inMatch, onLiveChange]);

  // Seat missed match.started / table payload — re-subscribe so room.joined brings lean table.
  const resubscribeRoom = useCallback(() => {
    const c = clientRef.current;
    if (c && spectatorRef.current && watchRoomIdRef.current) {
      void c.watchRoom(watchRoomIdRef.current).catch((err) => {
        setError(friendlyPlayPoolMpError(err));
      });
      return;
    }
    const id = roomIdRef.current || room?.roomId;
    if (!c || !id) return;
    try {
      c.setActiveRoomId?.(id);
      if (!c.isConnected?.()) {
        void c.connectWs?.().then(() => {
          c.send({ type: 'room.subscribe', roomId: id });
        });
        return;
      }
      c.send({ type: 'room.subscribe', roomId: id });
    } catch (err) {
      setError(friendlyPlayPoolMpError(err));
    }
  }, [room?.roomId]);

  useEffect(() => {
    if (!playing || !client || tableReady) return undefined;
    const t = window.setTimeout(() => resubscribeRoom(), 1200);
    return () => window.clearTimeout(t);
  }, [playing, client, tableReady, resubscribeRoom]);

  const leaveConfirm = (
    <LeaveGameConfirmModal
      open={leaveConfirmOpen}
      online
      onStay={() => setLeaveConfirmOpen(false)}
      onLeave={() => {
        setLeaveConfirmOpen(false);
        onBack?.();
      }}
    />
  );

  if (forfeit) {
    return <OnlineForfeitResult forfeit={forfeit} seat={seat} spectator={spectator} onBack={onBack} />;
  }

  if (resuming) {
    return (
      <div className={styles.wrap}>
        <button type="button" className={styles.back} onClick={onBack}>← Leave online</button>
        <p className={styles.note} role="status">Reconnecting to your table…</p>
      </div>
    );
  }

  if (coinFlip && client && !spectator) {
    return (
      <div className={styles.wrapWide}>
        <button type="button" className={styles.back} onClick={onBack}>← Leave online</button>
        <div className={styles.liveBanner}>
          {bannerPrefix}
          {room?.matchFormat ? <> · {matchLabel(room.matchFormat)}</> : null}
          {' · '}Coin flip{watchers}
        </div>
        {liveChat}
        <OnlineTableErrorBoundary label="online" onRetry={resubscribeRoom}>
          <OnlineCoinFlip
            client={client}
            seat={seat}
            name1={playerNames[1]}
            name2={playerNames[2]}
            onError={(err) => setError(friendlyPlayPoolMpError(err))}
          />
        </OnlineTableErrorBoundary>
        {error && <p className={styles.error}>{error}</p>}
      </div>
    );
  }

  if (playing && client && !tableReady) {
    return (
      <div className={styles.wrapWide}>
        <button type="button" className={styles.back} onClick={requestLiveLeave}>← Leave online</button>
        {leaveConfirm}
        <div className={styles.liveBanner}>
          {bannerPrefix}
        </div>
        {strip}
        {prompts}
        {liveChat}
        <p className={styles.note}>Loading table…</p>
        <button type="button" className={styles.linkish} onClick={resubscribeRoom}>
          Retry sync
        </button>
        {error && <p className={styles.error}>{error}</p>}
      </div>
    );
  }

  if (playing && client && tableReady) {
    const gameType = snapshot?.discipline || room?.discipline || discipline || GAME_NINE;
    const breaker = Number(snapshot?.shooter) === 2 ? 2 : 1;
    const liveFormat = snapshot?.matchFormat || room?.matchFormat || matchFormat || DEFAULT_MATCH;
    return (
      <div className={`${styles.wrapWide}${chatDocked ? ` ${styles.wrapDocked}` : ''}`}>
        <div className={styles.liveTop}>
          <button type="button" className={styles.backInline} onClick={requestLiveLeave}>← Leave</button>
          {leaveConfirm}
          {pauseDialog}
          <div className={styles.liveBannerInline}>
            {bannerPrefix}
            {' · '}{matchLabel(liveFormat)}{watchers}
          </div>
          {/* Chat shares the top row (pop-up panel) so it does not steal table height on phones. */}
          {!chatDocked && (
            <ChatDock
              table={chatProps}
              popUp
              open={tableChatOpen}
              onOpenChange={setTableChatOpen}
              tab={chatTab}
              onTabChange={setChatTab}
            />
          )}
        </div>
        {strip}
        {awayBanner}
        {pauseNotice}
        {prompts}
        {/* Always the same wrapper so docking/undocking chat never remounts the table. */}
        <div className={styles.liveLayout} ref={liveLayoutRef}>
        <div ref={liveGameRef} className={`${styles.liveGame}${chatDocked ? ` ${styles.liveGameDocked}` : ''}`}>
        <OnlineTableErrorBoundary label="online" onRetry={resubscribeRoom}>
          <SimplePoolGame
            gameType={gameType}
            vsComputer={false}
            playerNames={playerNames}
            initialBreaker={breaker}
            matchFormat={liveFormat}
            coinFlipOpen={false}
            sessionMountKey={null}
            onLeaveMatch={onBack}
            onlineRemote={{
              client,
              seat: spectator ? null : seat,
              spectator,
              initialSnapshot: snapshot,
              initialTable: table,
              room,
              onSavePause: spectator ? null : pauseUi.openFromMenu
            }}
            statsAccount={spectator ? null : statsAccount}
          />
          {/* Per-seat TipManager — dismiss/mute on this client must not affect the opponent. */}
          {!spectator && (
            <TipManager
              key={`tips-seat-${seat || 0}-${gameType}`}
              gameType={gameType}
              audienceSeat={Number(seat) === 2 ? 2 : 1}
            />
          )}
        </OnlineTableErrorBoundary>
        </div>
        {chatDocked && (
          <aside className={styles.liveChatDock}>
            <ChatDock table={chatProps} variant="docked" tab={chatTab} onTabChange={setChatTab} />
          </aside>
        )}
        </div>
        {error && <p className={styles.error}>{error}</p>}
      </div>
    );
  }

  return (
    <>
    {backdrop}
    {/* Portaled: the page wrapper's z-index would otherwise keep the dialog under the fixed hub header. */}
    {createPortal(
    <div className={styles.modalOverlay} onClick={room ? undefined : onBack} role="presentation">
    <div
      className={`${styles.wrap} ${styles.modalCard}`}
      role="dialog"
      aria-modal="true"
      aria-label="Online private match"
      onClick={(e) => e.stopPropagation()}
    >
      <button type="button" className={styles.modalClose} onClick={onBack} aria-label="Close">×</button>

      <header className={styles.hero}>
        <h1 className={styles.brand}>
          {isPublic ? 'Challenge table' : spectator ? 'Watch live game' : 'Online match'}
        </h1>
        <p className={styles.tagline}>
          {isPublic
            ? 'Winner stays. Next in line breaks.'
            : spectator
              ? 'You’re watching — the table goes live when the break starts.'
              : 'Share a code, or open a public table and take on all comers.'}
        </p>
      </header>

      {connecting && !room && (
        <div className={styles.connectingBanner} role="status" aria-live="polite">
          <span className={styles.spinner} aria-hidden="true" />
          <span>
            <strong>Loading connection…</strong>
            {slowConnect
              ? ' Waking up the match server. This can take up to a minute after a quiet spell.'
              : ' Connecting to the match server.'}
          </span>
        </div>
      )}

      {!spectator && (
        <label className={styles.nameField}>
          Your name at the table
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value.slice(0, 40))}
            maxLength={40}
            placeholder="Display name"
          />
        </label>
      )}

      {!room && spectator && (
        <p className={styles.note} role="status">Joining the live game…</p>
      )}

      {!room && !spectator && pauseDialog}
      {!room && !spectator && pauseNotice}
      {!room && !spectator && (
        <SavedPrivateMatchList
          matches={pauseUi.savedList}
          onResume={pauseUi.resumeSaved}
          onDiscard={pauseUi.discardSaved}
          disabled={connecting || busy}
        />
      )}

      {!room && !spectator && (
        <div className={styles.panels}>
          <section className={styles.panel} aria-label="Create a table">
            <h2 className={styles.panelTitle}>Create a table</h2>
            <TableModePicker
              mode={tableMode}
              onChange={changeTableMode}
              verified={verified}
              disabled={busy}
            />
            <p className={styles.panelHint}>
              {tableMode === 'public'
                ? 'Pick the game and format. Challengers join the line and play the winner.'
                : 'Pick the game and format, then invite your opponent.'}
            </p>

            <div className={styles.chipRow} role="group" aria-label="Discipline">
              {DISCIPLINES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={discipline === d.id ? styles.chipOn : styles.chip}
                  onClick={() => setDiscipline(d.id)}
                >
                  <img src={d.icon} alt="" />
                  {d.label}
                </button>
              ))}
            </div>

            <OnlineMatchFormatFields
              key={`${discipline}-${tableMode}`}
              discipline={discipline}
              initialMatch={matchFormat}
              onChange={onMatchFormatChange}
            />

            {tableMode === 'private' ? (
              <AllowSpectatorsToggle
                checked={allowSpectators}
                onChange={setAllowSpectators}
                disabled={busy}
              />
            ) : (
              <p className={styles.panelHint}>Public tables are always open to watchers.</p>
            )}

            <button
              type="button"
              className={styles.primaryBtn}
              disabled={busy || formatInvalid || connecting || (tableMode === 'public' && !verified)}
              onClick={createRoom}
            >
              {connecting
                ? 'Connecting…'
                : tableMode === 'public'
                  ? (verified ? 'Open challenge table' : 'Sign in to host a public table')
                  : 'Create table'}
            </button>
          </section>

          <section className={`${styles.panel} ${styles.panelJoin}`} aria-label="Join a table">
            <h2 className={styles.panelTitle}>Have a code?</h2>
            <div className={styles.joinRow}>
              <input
                className={styles.codeInput}
                placeholder="CODE"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                maxLength={8}
                aria-label="Room code"
              />
              <button
                type="button"
                className={styles.joinBtn}
                disabled={busy || connecting || !joinCode.trim()}
                onClick={joinRoom}
              >
                Join
              </button>
            </div>
          </section>
        </div>
      )}

      {room && isPublic && (
        <ChallengeTablePanel
          room={room}
          seat={seat}
          spectator={spectator}
          ct={ct}
          verified={verified}
          disciplineLabel={disciplineLabel(roomDiscipline)}
          onLeave={leavePublicTable}
        />
      )}
      {prompts}

      {room && !spectator && !isPublic && (
        <OnlineWaitingRoom
          room={room}
          seat={seat}
          myUserId={myUserId || identity.userId}
          disciplineLabel={disciplineLabel(roomDiscipline)}
          readyCount={readyCount}
          busy={busy}
          copied={copied === 'invite'}
          onCopy={() => copyInvite(room.code, 'invite')}
          onToggleReady={toggleReady}
          onLeave={leaveTable}
        />
      )}

      {room && spectator && !isPublic && (
        <SpectatorWaiting
          room={room}
          disciplineLabel={disciplineLabel(roomDiscipline)}
          onLeave={onBack}
        />
      )}

      {room && <TableChat {...chatProps} variant="inline" />}

      {error && <p className={styles.error}>{error}</p>}

      <details className={styles.connection} open={mpMisconfigured || undefined}>
        <summary>Connection details</summary>
        <div className={styles.connectionBody}>
          Server <code>{mpUrl}</code>
          <br />
          Link status: {status}
          <br />
          {mpMisconfigured ? (
            <>
              This live page cannot use localhost. Deploy <code>services/play-pool-mp</code>, then rebuild
              FrontEnd with <code>VITE_PLAY_POOL_MP_URL</code> set to that HTTPS URL.
            </>
          ) : (
            <>
              If Create/Join fails locally: <code>cd services/play-pool-mp</code> then <code>npm run dev</code>.
            </>
          )}
        </div>
      </details>
    </div>
    </div>,
    document.body
    )}
    </>
  );
}
