import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GAME_EIGHT, GAME_NINE, GAME_ONE_POCKET, GAME_STRAIGHT, GAME_TEN } from '../gameRules';
import { getPlayPoolMpHttpUrl } from './mpConfig.js';
import { getPlayPoolMpDevIdentity } from './mpIdentity.js';
import { createMpClient } from './createMpClient.js';
import SimplePoolGame from '../SimplePoolGame.jsx';
import OnlineCoinFlip from './OnlineCoinFlip.jsx';
import OnlineTableErrorBoundary from './OnlineTableErrorBoundary.jsx';
import TipManager from '../TipManager.jsx';
import styles from './OnlinePrivateLobby.module.css';

const DISCIPLINES = [
  { id: GAME_EIGHT, label: '8-Ball' },
  { id: GAME_NINE, label: '9-Ball' },
  { id: GAME_TEN, label: '10-Ball' },
  { id: GAME_ONE_POCKET, label: 'One Pocket' },
  { id: GAME_STRAIGHT, label: 'Straight Pool' }
];

/**
 * Online lobby + live table once the server match is playing.
 */
export default function OnlinePrivateLobby({ onBack, initialDiscipline = GAME_NINE }) {
  const identity = useMemo(() => getPlayPoolMpDevIdentity(), []);
  const clientRef = useRef(null);
  const roomIdRef = useRef(null);
  const [client, setClient] = useState(null);
  const [discipline, setDiscipline] = useState(initialDiscipline || GAME_NINE);
  const [joinCode, setJoinCode] = useState('');
  const [displayName, setDisplayName] = useState(identity.displayName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [room, setRoom] = useState(null);
  const [seat, setSeat] = useState(null);
  const [snapshot, setSnapshot] = useState(null);
  const [table, setTable] = useState(null);
  const [status, setStatus] = useState('idle');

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
      setError(err?.message || String(err));
      return undefined;
    }
    clientRef.current = client;
    setClient(client);

    (async () => {
      try {
        await client.connectWs();
        if (cancelled) return;
        if (roomIdRef.current) {
          client.setActiveRoomId?.(roomIdRef.current);
          client.send({ type: 'room.subscribe', roomId: roomIdRef.current });
        }
      } catch (err) {
        if (!cancelled) setError(err?.message || String(err));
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

  const createRoom = async () => {
    setBusy(true);
    setError(null);
    try {
      const client = await ensureWs();
      const created = await client.createRoom({
        discipline,
        matchFormat: { type: 'single' },
        displayName: displayName || identity.displayName
      });
      roomIdRef.current = created.room.roomId;
      client.setActiveRoomId?.(created.room.roomId);
      setRoom(created.room);
      setSeat(1);
      client.send({ type: 'room.subscribe', roomId: created.room.roomId });
    } catch (err) {
      setError(err?.message || String(err));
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
      setError(err?.message || String(err));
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
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const copyInvite = async () => {
    if (!room?.code) return;
    try {
      await navigator.clipboard.writeText(room.code);
    } catch {
      setError('Could not copy code');
    }
  };

  const me = room?.seats?.find((s) => s.userId === identity.userId);
  const coinFlip = room?.status === 'coin_flip';
  // Prefer room.status — a leftover game_complete snapshot must not keep the table mounted.
  const playing = !coinFlip && (room?.status === 'playing' || Boolean(snapshot?.lifecycle));
  const tableReady = Boolean(table?.cueBall) && Array.isArray(table?.balls) && table.balls.length > 0;
  const mpUrl = getPlayPoolMpHttpUrl();
  const readyCount = (room?.seats || []).filter((s) => s.userId && s.ready).length;
  const playerNames = {
    1: room?.seats?.find((s) => Number(s.seat) === 1)?.displayName || 'Player 1',
    2: room?.seats?.find((s) => Number(s.seat) === 2)?.displayName || 'Player 2'
  };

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
      setError(err?.message || String(err));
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
          {' · '}WS: {status}
          {' · '}Coin flip
        </div>
        <OnlineTableErrorBoundary onRetry={resubscribeRoom}>
          <OnlineCoinFlip
            client={client}
            seat={seat}
            name1={playerNames[1]}
            name2={playerNames[2]}
            onError={(err) => setError(err?.message || String(err))}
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
          {' · '}WS: {status}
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
    return (
      <div className={styles.wrapWide}>
        <button type="button" className={styles.back} onClick={onBack}>← Leave online</button>
        <div className={styles.liveBanner}>
          Online · code <strong>{room?.code}</strong> · seat {seat}
          {' · '}WS: {status}
        </div>
        <OnlineTableErrorBoundary onRetry={resubscribeRoom}>
          <SimplePoolGame
            gameType={gameType}
            vsComputer={false}
            playerNames={playerNames}
            initialBreaker={breaker}
            coinFlipOpen={false}
            sessionMountKey={null}
            onlineRemote={{
              client,
              seat,
              initialSnapshot: snapshot,
              initialTable: table,
              room
            }}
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
    <div className={styles.wrap}>
      <button type="button" className={styles.back} onClick={onBack}>← Back</button>
      <h2>Online private match</h2>
      <p className={styles.note}>
        Talking to <code>{mpUrl}</code>. If Create/Join fails, start the MP server:
        {' '}<code>cd services/play-pool-mp</code> then <code>npm run dev</code>.
      </p>

      <label className={styles.field}>
        Display name
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value.slice(0, 40))}
          maxLength={40}
        />
      </label>

      {!room && (
        <>
          <label className={styles.field}>
            Discipline
            <select value={discipline} onChange={(e) => setDiscipline(e.target.value)}>
              {DISCIPLINES.map((d) => (
                <option key={d.id} value={d.id}>{d.label}</option>
              ))}
            </select>
          </label>
          <div className={styles.row}>
            <button type="button" disabled={busy} onClick={createRoom}>
              Create room
            </button>
          </div>
          <div className={styles.row}>
            <input
              className={styles.codeInput}
              placeholder="Room code"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              maxLength={8}
            />
            <button type="button" disabled={busy || !joinCode.trim()} onClick={joinRoom}>
              Join
            </button>
          </div>
        </>
      )}

      {room && (
        <div className={styles.roomCard}>
          <div className={styles.roomMeta}>
            <span>Code <strong>{room.code}</strong></span>
            <button type="button" className={styles.linkish} onClick={copyInvite}>Copy</button>
            <span className={styles.pill}>{room.status}</span>
            {seat != null && <span className={styles.pill}>Seat {seat}</span>}
          </div>
          <ul className={styles.seats}>
            {(room.seats || []).map((s) => (
              <li key={s.seat}>
                Seat {s.seat}: {s.displayName || '—'}
                {s.ready ? ' · ready' : ''}
                {s.connected ? '' : ' · offline'}
              </li>
            ))}
          </ul>
          <p className={styles.note}>{readyCount}/2 ready</p>
          <button type="button" disabled={busy} onClick={toggleReady}>
            {me?.ready ? 'Unready' : 'Ready up'}
          </button>
        </div>
      )}

      {error && <p className={styles.error}>{error}</p>}
      <p className={styles.status}>WS: {status}</p>
    </div>
  );
}
