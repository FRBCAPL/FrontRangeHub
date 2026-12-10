import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GAME_EIGHT, GAME_NINE, GAME_ONE_POCKET, GAME_STRAIGHT, GAME_TEN } from '../gameRules';
import { DEFAULT_MATCH, matchLabel } from '../matchFormat';
import {
  friendlyPlayPoolMpError,
  getPlayPoolMpHttpUrl,
  isPlayPoolMpMisconfiguredForHost
} from './mpConfig.js';
import { getPlayPoolMpDevIdentity } from './mpIdentity.js';
import { createMpClient } from './createMpClient.js';
import SimplePoolGame from '../SimplePoolGame.jsx';
import OnlineCoinFlip from './OnlineCoinFlip.jsx';
import OnlineMatchFormatFields from './OnlineMatchFormatFields.jsx';
import OnlineTableErrorBoundary from './OnlineTableErrorBoundary.jsx';
import OnlineWaitingRoom from './OnlineWaitingRoom.jsx';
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
  onLiveChange
}) {
  const identity = useMemo(() => getPlayPoolMpDevIdentity(), []);
  const clientRef = useRef(null);
  const roomIdRef = useRef(null);
  const [client, setClient] = useState(null);
  const [discipline, setDiscipline] = useState(initialDiscipline || GAME_NINE);
  const [matchFormat, setMatchFormat] = useState(DEFAULT_MATCH);
  const [formatInvalid, setFormatInvalid] = useState(false);
  const [joinCode, setJoinCode] = useState('');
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
  const [copied, setCopied] = useState(false);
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
    let client;
    let cancelled = false;
    try {
      client = createMpClient({
        token: identity.token,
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
          if (msg.type === 'room.joined' || msg.type === 'room.state') {
            if (msg.room) {
              // setActiveRoomId only when id changes — same id must not re-subscribe
              // (that looped room.joined and flashed seat names).
              if (roomIdRef.current !== msg.room.roomId) {
                roomIdRef.current = msg.room.roomId;
                clientRef.current?.setActiveRoomId?.(msg.room.roomId);
              }
              setRoom(msg.room);
            }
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
            setError(msg.reason || 'server-error');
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
  const copyInvite = useCallback(async (code) => {
    const text = String(code || '').trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Denied / unavailable — room is fine; user can still read the code on screen.
      setCopied(false);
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
        displayName: displayName || identity.displayName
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

  const toggleReady = async () => {
    if (!room?.roomId) return;
    setBusy(true);
    setError(null);
    try {
      const client = await ensureWs();
      const me = room.seats?.find((s) => s.userId === identity.userId);
      client.send({ type: 'room.ready', ready: !me?.ready });
    } catch (err) {
      setError(friendlyPlayPoolMpError(err));
    } finally {
      setBusy(false);
    }
  };

  const leaveTable = () => {
    roomIdRef.current = null;
    setRoom(null);
    setSeat(null);
    setSnapshot(null);
    setTable(null);
    setCopied(false);
    setError(null);
    try {
      clientRef.current?.setActiveRoomId?.(null);
    } catch {
      /* isolate */
    }
  };

  const coinFlip = room?.status === 'coin_flip';
  // Prefer room.status — a leftover game_complete snapshot must not keep the table mounted.
  const playing = !coinFlip && (room?.status === 'playing' || Boolean(snapshot?.lifecycle));
  const tableReady = Boolean(table?.cueBall) && Array.isArray(table?.balls) && table.balls.length > 0;
  const mpUrl = getPlayPoolMpHttpUrl();
  const mpMisconfigured = isPlayPoolMpMisconfiguredForHost();
  const readyCount = (room?.seats || []).filter((s) => s.userId && s.ready).length;
  const playerNames = {
    1: room?.seats?.find((s) => Number(s.seat) === 1)?.displayName || 'Player 1',
    2: room?.seats?.find((s) => Number(s.seat) === 2)?.displayName || 'Player 2'
  };
  const roomDiscipline = room?.discipline || discipline;
  const inMatch = Boolean(client && (coinFlip || playing));

  useEffect(() => {
    onLiveChange?.(inMatch);
  }, [inMatch, onLiveChange]);

  // Seat missed match.started / table payload — re-subscribe so room.joined brings lean table.
  const resubscribeRoom = useCallback(() => {
    const c = clientRef.current;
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

  if (coinFlip && client) {
    return (
      <div className={styles.wrapWide}>
        <button type="button" className={styles.back} onClick={onBack}>← Leave online</button>
        <div className={styles.liveBanner}>
          Online · code <strong>{room?.code}</strong> · seat {seat}
          {room?.matchFormat ? <> · {matchLabel(room.matchFormat)}</> : null}
          {' · '}Coin flip
        </div>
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
        <button type="button" className={styles.back} onClick={onBack}>← Leave online</button>
        <div className={styles.liveBanner}>
          Online · code <strong>{room?.code}</strong> · seat {seat}
        </div>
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
      <div className={styles.wrapWide}>
        <button type="button" className={styles.back} onClick={onBack}>← Leave online</button>
        <div className={styles.liveBanner}>
          Online · code <strong>{room?.code}</strong> · seat {seat}
          {' · '}{matchLabel(liveFormat)}
        </div>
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
              seat,
              initialSnapshot: snapshot,
              initialTable: table,
              room
            }}
            statsAccount={statsAccount}
          />
          {/* Per-seat TipManager — dismiss/mute on this client must not affect the opponent. */}
          <TipManager
            key={`tips-seat-${seat || 0}-${gameType}`}
            gameType={gameType}
            audienceSeat={Number(seat) === 2 ? 2 : 1}
          />
        </OnlineTableErrorBoundary>
        {error && <p className={styles.error}>{error}</p>}
      </div>
    );
  }

  return (
    <>
    {backdrop}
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
        <h1 className={styles.brand}>Private match</h1>
        <p className={styles.tagline}>Share a code. Ready up. First table wins the night.</p>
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

      <label className={styles.nameField}>
        Your name at the table
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value.slice(0, 40))}
          maxLength={40}
          placeholder="Display name"
        />
      </label>

      {!room && (
        <div className={styles.panels}>
          <section className={styles.panel} aria-label="Create a table">
            <h2 className={styles.panelTitle}>Create a table</h2>
            <p className={styles.panelHint}>Pick the game and format, then invite your opponent.</p>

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
              key={discipline}
              discipline={discipline}
              initialMatch={matchFormat}
              onChange={onMatchFormatChange}
            />

            <button
              type="button"
              className={styles.primaryBtn}
              disabled={busy || formatInvalid || connecting}
              onClick={createRoom}
            >
              {connecting ? 'Connecting…' : 'Create table'}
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

      {room && (
        <OnlineWaitingRoom
          room={room}
          seat={seat}
          myUserId={identity.userId}
          disciplineLabel={disciplineLabel(roomDiscipline)}
          readyCount={readyCount}
          busy={busy}
          copied={copied}
          onCopy={() => copyInvite(room.code)}
          onToggleReady={toggleReady}
          onLeave={leaveTable}
        />
      )}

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
    </div>
    </>
  );
}
