import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  drawOnlineTable,
  pointerToTable,
  preloadOnlineTableArt,
  TABLE_WIDTH,
  TABLE_HEIGHT
} from './onlineTableDraw.js';
import { flightToLeanTable, playOnlineFlight } from './onlineTableModel.js';
import OnlineShotControls, { DEFAULT_SHOT_POWER } from './OnlineShotControls.jsx';
import styles from './OnlineMatchTable.module.css';

function nextCommandId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Online match table — server owns GameSession; this client aims/shoots and
 * animates from shot.began resolved strike (no local authority host).
 */
export default function OnlineMatchTable({
  client,
  seat,
  initialSnapshot = null,
  initialTable = null,
  room = null
}) {
  const canvasRef = useRef(null);
  const cancelFlightRef = useRef(null);
  const pendingCommandsRef = useRef(new Map());
  const animatingRef = useRef(false);
  const pendingSettleRef = useRef(null);
  const activeShotIdRef = useRef(null);
  const flightDoneRef = useRef(false);
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [table, setTable] = useState(initialTable);
  const [aimAngle, setAimAngle] = useState(0);
  const [power, setPower] = useState(DEFAULT_SHOT_POWER);
  const [english, setEnglish] = useState(0);
  const [englishDirection, setEnglishDirection] = useState(0);
  const [aimLocked, setAimLocked] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [hint, setHint] = useState(null);

  animatingRef.current = animating;

  const shooterSeat = snapshot?.shooter ?? null;
  const isShooter = seat != null && shooterSeat != null && Number(seat) === Number(shooterSeat);
  const canAim = isShooter && !animating && !busy && snapshot?.lifecycle === 'rack_active';

  const redraw = useCallback((nextTable, angle, showAim, locked) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // HiDPI: back the canvas by CSS size × devicePixelRatio so balls stay sharp when stretched.
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cssW = canvas.clientWidth || TABLE_WIDTH;
    const cssH = cssW * (TABLE_HEIGHT / TABLE_WIDTH);
    const bw = Math.max(1, Math.round(cssW * dpr));
    const bh = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    const scale = bw / TABLE_WIDTH;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';

    drawOnlineTable(ctx, {
      table: nextTable,
      aimAngle: angle,
      showAim,
      aimLocked: locked,
      english,
      englishDirection
    });
  }, [english, englishDirection]);

  useEffect(() => {
    const stop = preloadOnlineTableArt(() => {
      redraw(table, aimAngle, canAim && !animating, aimLocked);
    });
    redraw(table, aimAngle, canAim && !animating, aimLocked);
    const onResize = () => redraw(table, aimAngle, canAim && !animating, aimLocked);
    window.addEventListener('resize', onResize);
    return () => {
      stop();
      window.removeEventListener('resize', onResize);
    };
  }, [table, aimAngle, canAim, animating, aimLocked, redraw]);

  const waitCommandResult = (commandId) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingCommandsRef.current.delete(commandId);
      reject(new Error('command-timeout'));
    }, 20000);
    pendingCommandsRef.current.set(commandId, (msg) => {
      clearTimeout(timer);
      pendingCommandsRef.current.delete(commandId);
      resolve(msg);
    });
  });

  const sendCommand = async (command) => {
    if (!client?.isConnected?.()) {
      await client.connectWs();
    }
    const commandId = command.commandId || nextCommandId('cmd');
    const envelope = { ...command, commandId };
    const resultP = waitCommandResult(commandId);
    client.send({ type: 'command', command: envelope });
    return resultP;
  };

  useEffect(() => {
    if (!client?.subscribe) return undefined;
    const unsub = client.subscribe((msg) => {
      if (msg.type === 'command.result' && msg.commandId) {
        const fn = pendingCommandsRef.current.get(msg.commandId);
        if (fn) fn(msg);
      }

      if (msg.type === 'room.joined' || msg.type === 'match.started') {
        if (msg.snapshot) setSnapshot(msg.snapshot);
        if (msg.table) setTable(msg.table);
      }
      if (msg.type === 'session.update') {
        if (msg.snapshot) setSnapshot(msg.snapshot);
        if (msg.table && !animatingRef.current) setTable(msg.table);
      }
      if (msg.type === 'shot.began') {
        const shotId = msg.shotId || msg.strike?.shotId || null;
        activeShotIdRef.current = shotId;
        pendingSettleRef.current = null;
        flightDoneRef.current = false;
        animatingRef.current = true;
        setAnimating(true);
        setHint('Shot in flight…');
        if (msg.snapshot) setSnapshot(msg.snapshot);
        if (cancelFlightRef.current) cancelFlightRef.current();

        const applyAuthoritySettle = (settle) => {
          if (!settle) return;
          if (settle.snapshot) setSnapshot(settle.snapshot);
          if (settle.table) setTable(settle.table);
          animatingRef.current = false;
          setAnimating(false);
          setAimLocked(false);
          setHint(null);
          setBusy(false);
          pendingSettleRef.current = null;
          activeShotIdRef.current = null;
          flightDoneRef.current = false;
        };

        cancelFlightRef.current = playOnlineFlight({
          tableBefore: msg.tableBefore,
          strike: { ...msg.strike, shotId },
          onFrame: (flight) => {
            setTable(flightToLeanTable(flight));
          },
          onDone: () => {
            cancelFlightRef.current = null;
            flightDoneRef.current = true;
            // Server settle often arrives before flight ends — apply when both ready.
            if (pendingSettleRef.current) {
              applyAuthoritySettle(pendingSettleRef.current);
            }
          }
        });
      }
      if (msg.type === 'shot.settled') {
        const settle = {
          shotId: msg.shotId || null,
          snapshot: msg.snapshot || null,
          table: msg.table || null
        };
        // Keep animating until local flight finishes; then snap to authority table.
        if (animatingRef.current && !flightDoneRef.current) {
          pendingSettleRef.current = settle;
          if (msg.snapshot) setSnapshot(msg.snapshot);
        } else {
          if (cancelFlightRef.current) {
            cancelFlightRef.current();
            cancelFlightRef.current = null;
          }
          if (settle.snapshot) setSnapshot(settle.snapshot);
          if (settle.table) setTable(settle.table);
          animatingRef.current = false;
          setAnimating(false);
          setAimLocked(false);
          setHint(null);
          setBusy(false);
          pendingSettleRef.current = null;
          activeShotIdRef.current = null;
          flightDoneRef.current = false;
        }
      }
      if (msg.type === 'error') {
        setError(msg.reason || 'server-error');
        setBusy(false);
      }
    });
    return () => {
      unsub();
      if (cancelFlightRef.current) cancelFlightRef.current();
    };
  }, [client]);

  const onPointerMove = (e) => {
    if (!canAim || aimLocked) return;
    const canvas = canvasRef.current;
    const cue = table?.cueBall;
    if (!canvas || !cue) return;
    const pt = pointerToTable(canvas, e.clientX, e.clientY);
    setAimAngle(Math.atan2(pt.y - cue.y, pt.x - cue.x));
  };

  const onPointerDown = (e) => {
    if (!canAim) return;
    if (aimLocked) {
      setAimLocked(false);
      return;
    }
    onPointerMove(e);
  };

  const handleShoot = async (stroke = {}) => {
    if (!canAim || !snapshot) return;
    setBusy(true);
    setError(null);
    setHint('Sending shot…');
    const shotPower = typeof stroke.power === 'number' ? stroke.power : power;
    const timingOffset = typeof stroke.timingOffset === 'number' ? stroke.timingOffset : 0;
    const powerOffset = typeof stroke.powerOffset === 'number' ? stroke.powerOffset : 0;
    const shotEnglish = typeof stroke.english === 'number' ? stroke.english : english;
    const shotEnglishDir = typeof stroke.englishDirection === 'number'
      ? stroke.englishDirection
      : englishDirection;
    try {
      let version = snapshot.stateVersion;
      const intent = await sendCommand({
        commandId: nextCommandId('intent'),
        type: 'SUBMIT_SHOT_INTENT',
        expectedStateVersion: version,
        payload: {
          angle: aimAngle,
          power: shotPower,
          timingOffset,
          powerOffset,
          strikeKind: 'human',
          english: shotEnglish,
          englishDirection: shotEnglishDir
        }
      });
      if (!intent.ok) {
        throw new Error(intent.reason || intent.dispatch?.reason || 'intent-rejected');
      }
      if (intent.snapshot) {
        setSnapshot(intent.snapshot);
        version = intent.snapshot.stateVersion;
      }
      const began = await sendCommand({
        commandId: nextCommandId('begin'),
        type: 'BEGIN_SHOT',
        expectedStateVersion: version,
        payload: {}
      });
      if (!began.ok) {
        throw new Error(began.reason || began.dispatch?.reason || 'begin-rejected');
      }
      if (began.snapshot) setSnapshot(began.snapshot);
      setAimLocked(false);
      setPower(DEFAULT_SHOT_POWER);
      setEnglish(0);
      setEnglishDirection(0);
    } catch (err) {
      setError(err?.message || String(err));
      setBusy(false);
      setHint(null);
    }
  };

  // Mouse wheel fine-aims on the table (same idea as local).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const onWheel = (event) => {
      if (!canAim || aimLocked) return;
      event.preventDefault();
      const step = (event.shiftKey ? 0.4 : 1.2) * (Math.PI / 180);
      const dir = event.deltaY > 0 ? 1 : -1;
      setAimAngle((a) => a + dir * step);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [canAim, aimLocked]);

  const wins = snapshot?.match?.wins || snapshot?.scores || {};
  const names = {
    1: room?.seats?.find((s) => s.seat === 1)?.displayName || 'Seat 1',
    2: room?.seats?.find((s) => s.seat === 2)?.displayName || 'Seat 2'
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.hud}>
        <div>
          <strong>{names[1]}</strong> {Number(wins[1]) || 0}
          {' — '}
          {Number(wins[2]) || 0} <strong>{names[2]}</strong>
        </div>
        <div className={styles.meta}>
          {snapshot?.discipline || 'match'}
          {' · '}
          {isShooter ? 'Your shot' : `Seat ${shooterSeat ?? '—'} shooting`}
          {snapshot?.phase ? ` · ${snapshot.phase}` : ''}
        </div>
      </div>

      <div className={styles.tableShell}>
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          onPointerMove={onPointerMove}
          onPointerDown={onPointerDown}
        />
      </div>

      {!canAim && (
        <p className={styles.wait}>
          {animating ? 'Balls moving…' : isShooter ? 'Wait for your turn state…' : 'Opponent is shooting'}
        </p>
      )}

      <OnlineShotControls
        enabled={canAim}
        aimLocked={aimLocked}
        animating={animating || busy}
        power={power}
        onPowerChange={setPower}
        english={english}
        englishDirection={englishDirection}
        onEnglishChange={(intensity, degrees) => {
          setEnglish(intensity);
          setEnglishDirection(degrees);
        }}
        onNudgeAim={(deg) => {
          if (!canAim || aimLocked) return;
          setAimAngle((a) => a + (deg * Math.PI) / 180);
        }}
        onToggleAimLock={() => setAimLocked((v) => !v)}
        onShoot={handleShoot}
        table={table}
        discipline={snapshot?.discipline || room?.discipline || 'nineball'}
      />

      {hint && <p className={styles.hint}>{hint}</p>}
      {error && <p className={styles.error}>{error}</p>}
      {snapshot?.pendingDecision && (
        <p className={styles.hint}>
          Decision pending ({snapshot.pendingDecision.kind}) — decision UI next.
        </p>
      )}
    </div>
  );
}
