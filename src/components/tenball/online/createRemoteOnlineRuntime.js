/**
 * Remote online runtime — same call surface SimplePoolGame uses locally
 * (humanForSeat → commitAndBeginShot / placeCue / setCall / resolveDecision),
 * but authority lives on play-pool-mp. Presentation (aim chrome, meters) stays in SPG.
 */
import { hydrateLeanTable, playOnlineFlight } from './onlineTableModel.js';
import { mapPendingDecisionToHostFlags } from '../session/host/syncHostViewFromSession.js';
import {
  plansFromSessionEvent,
  applyRemotePresentationPlans
} from './remoteSessionPresentation.js';

const REMOTE_RUNTIME_VERSION = 'online-remote-1';

function nextCommandId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function bihMeta(snap, leanTable = null) {
  const cue = leanTable?.cueBall;
  const raw = snap?.ballInHand;
  if (cue?.ballInHand) {
    return {
      ballInHand: true,
      region: cue.region || (typeof raw === 'object' && raw?.region) || 'anywhere',
      placementCommitted: Boolean(cue.placementCommitted)
    };
  }
  if (!raw) {
    return {
      ballInHand: snap?.phase === 'break',
      region: snap?.phase === 'break' ? 'kitchen' : null,
      placementCommitted: false
    };
  }
  if (typeof raw === 'object') {
    return {
      ballInHand: true,
      region: raw.region || (snap?.phase === 'break' ? 'kitchen' : 'anywhere'),
      placementCommitted: false
    };
  }
  return {
    ballInHand: Boolean(raw),
    region: snap?.phase === 'break' ? 'kitchen' : 'anywhere',
    placementCommitted: false
  };
}

/**
 * Lean MP table + snapshot → host gameState fields + getSnapshot()-compatible shape.
 */
export function leanToHostTable(lean, snap) {
  const full = hydrateLeanTable(lean);
  if (!full?.cueBall) return null;
  const meta = bihMeta(snap, lean);
  return {
    cueBall: {
      ...full.cueBall,
      vx: 0,
      vy: 0,
      isMoving: false,
      ballInHand: meta.ballInHand,
      region: meta.region || undefined,
      placementCommitted: Boolean(meta.placementCommitted)
    },
    balls: (full.balls || []).map((b) => ({ ...b, vx: 0, vy: 0, isMoving: false }))
  };
}

function snapshotForHost(leanSnap, leanTable) {
  const table = leanToHostTable(leanTable, leanSnap) || {
    cueBall: null,
    balls: []
  };
  const meta = bihMeta(leanSnap, leanTable);
  if (table.cueBall) {
    table.cueBall = {
      ...table.cueBall,
      ballInHand: meta.ballInHand,
      region: meta.region || table.cueBall.region,
      placementCommitted: Boolean(meta.placementCommitted)
    };
  }
  return {
    sessionId: leanSnap?.sessionId || null,
    lifecycle: leanSnap?.lifecycle || null,
    stateVersion: leanSnap?.stateVersion ?? 0,
    discipline: leanSnap?.discipline || null,
    matchFormat: leanSnap?.matchFormat || null,
    match: leanSnap?.match || null,
    pendingDecision: leanSnap?.pendingDecision || null,
    ballInHand: leanSnap?.ballInHand || null,
    pushOutAvailable: Boolean(leanSnap?.pushOutAvailable),
    scores: leanSnap?.scores || null,
    consecutiveFouls: leanSnap?.consecutiveFouls || null,
    rules: {
      shooter: leanSnap?.shooter ?? 1,
      phase: leanSnap?.phase || 'break',
      ballInHand: leanSnap?.ballInHand || null,
      pushOut: { available: Boolean(leanSnap?.pushOutAvailable) },
      scores: leanSnap?.scores || null,
      consecutiveFouls: leanSnap?.consecutiveFouls || null
    },
    table,
    lastResolvedStrike: leanSnap?.lastResolvedStrike || null
  };
}

/**
 * @param {object} args
 * @param {ReturnType<import('./createMpClient.js').createMpClient>} args.client
 * @param {number} args.seat
 * @param {object|null} args.initialSnapshot
 * @param {object|null} args.initialTable
 * @param {() => object} [args.getPresentationHost]
 * @param {(fn: (prev: object) => object) => void} args.setGameState
 * @param {(result: object) => void} [args.onCommandRejected]
 * @param {{1?: string, 2?: string}} [args.names]
 */
export function createRemoteOnlineRuntime({
  client,
  seat,
  initialSnapshot = null,
  initialTable = null,
  getPresentationHost = null,
  setGameState,
  onCommandRejected = null,
  names = null
}) {
  if (!client) throw new Error('createRemoteOnlineRuntime requires client');

  let disposed = false;
  let leanSnap = initialSnapshot || null;
  let leanTable = initialTable || null;
  let cancelFlight = null;
  let pendingSettle = null;
  let flightDone = false;
  let animating = false;
  let lastTerminalKey = null;
  let aimFlushTimer = null;
  let pendingAimPreview = null;
  let lastAimSentAt = 0;
  let pendingPresentationPlans = [];
  let activeShotId = null;
  /** Server settles before shot.began arrives — defer popups until local flight ends. */
  let expectLocalFlight = false;
  const pendingCommands = new Map();
  let commandChain = Promise.resolve();
  const mySeat = Number(seat) === 2 ? 2 : 1;
  const POST_SHOT_PRESENTATION_EVENTS = new Set([
    'settlement-committed',
    'decision-required',
    'decision-resolved',
    'game-complete',
    'match-complete',
    'rules-evaluated'
  ]);
  const seatNames = {
    1: (names?.[1] || '').trim() || 'Player 1',
    2: (names?.[2] || '').trim() || 'Player 2'
  };

  const host = () => (typeof getPresentationHost === 'function' ? getPresentationHost() : null);

  function resolveNames() {
    const h = host();
    const fromHost = h?.playerNames;
    return {
      1: (fromHost?.[1] || seatNames[1] || '').trim() || 'Player 1',
      2: (fromHost?.[2] || seatNames[2] || '').trim() || 'Player 2'
    };
  }

  function presentationDeferred() {
    return Boolean(animating || expectLocalFlight || pendingSettle);
  }

  function queuePresentationPlans(plans, { forceDefer = false } = {}) {
    if (!plans?.length) return;
    if (forceDefer || presentationDeferred()) {
      pendingPresentationPlans.push(...plans);
      return;
    }
    applyRemotePresentationPlans(plans, host());
  }

  function flushPresentationPlans() {
    if (!pendingPresentationPlans.length) return;
    const plans = pendingPresentationPlans;
    pendingPresentationPlans = [];
    applyRemotePresentationPlans(plans, host());
  }

  function resolveWinner(snap) {
    const fromMatch = Number(snap?.match?.lastWinner ?? snap?.match?.winner);
    if (fromMatch === 1 || fromMatch === 2) return fromMatch;
    const wins = snap?.match?.wins;
    if (wins && (Number(wins[1]) || 0) !== (Number(wins[2]) || 0)) {
      return (Number(wins[1]) || 0) > (Number(wins[2]) || 0) ? 1 : 2;
    }
    return null;
  }

  function maybeAnnounceTerminal(snap) {
    if (presentationDeferred()) return;
    const life = snap?.lifecycle;
    if (life !== 'game_complete' && life !== 'match_complete') return;
    const key = `${life}:${snap?.stateVersion}:${snap?.match?.wins?.[1] ?? 0}:${snap?.match?.wins?.[2] ?? 0}`;
    if (key === lastTerminalKey) return;
    lastTerminalKey = key;
    const winner = resolveWinner(snap);
    const h = host();
    if (!h || typeof h.onGameTerminal !== 'function') return;
    try {
      h.onGameTerminal({
        kind: life === 'match_complete' ? 'match-complete' : 'game-terminal',
        winner,
        wins: snap?.match?.wins
          ? { 1: snap.match.wins[1] || 0, 2: snap.match.wins[2] || 0 }
          : null,
        terminal: { winner, kind: 'rack-win' }
      });
    } catch {
      /* isolate */
    }
  }

  function mapHostPhase(snap) {
    const life = snap?.lifecycle;
    if (life === 'game_complete' || life === 'match_complete') return 'end';
    if (snap?.phase === 'play') return 'play';
    return snap?.phase || 'break';
  }

  function assertLive() {
    if (disposed) throw new Error('remote-runtime-disposed');
  }

  function getSnapshot() {
    return snapshotForHost(leanSnap, leanTable);
  }

  function getLifecycle() {
    // Server settles in the same tick as shot.began; keep presentation in-flight
    // until local repro animation finishes or we would never paint frames.
    if (animating) return 'shot_in_flight';
    return leanSnap?.lifecycle || null;
  }

  function tableBallCount(t) {
    return Array.isArray(t?.balls) ? t.balls.length : 0;
  }

  function applyLean(nextSnap, nextTable, { forceTable = false } = {}) {
    if (nextSnap) leanSnap = nextSnap;
    if (!nextTable || (animating && !forceTable)) return;
    // Never replace a good rack with an empty/partial table update (mount race).
    const incoming = tableBallCount(nextTable);
    const current = tableBallCount(leanTable);
    if (incoming > 0 || current === 0) {
      leanTable = nextTable;
      return;
    }
    if (nextTable.cueBall && leanTable) {
      leanTable = {
        ...leanTable,
        cueBall: nextTable.cueBall
      };
    }
  }

  function publishHostFromAuthority({ clearFlight = false } = {}) {
    const snap = getSnapshot();
    const table = snap.table || {};
    const shooter = Number(snap.rules?.shooter) === 2 ? 2 : 1;
    const phase = mapHostPhase(leanSnap);
    const bih = Boolean(table.cueBall?.ballInHand);
    const scratch = bih && table.cueBall?.region === 'kitchen' && phase !== 'break';
    const nextBalls = Array.isArray(table.balls) ? table.balls : null;

    if (clearFlight) {
      try {
        host()?.clearFlightRender?.();
      } catch {
        /* isolate */
      }
    }

    setGameState((prev) => ({
      ...prev,
      // Keep prior object balls if authority briefly publishes an empty list.
      balls: nextBalls && nextBalls.length > 0
        ? nextBalls.map((b) => ({ ...b }))
        : (Array.isArray(prev.balls) && prev.balls.length ? prev.balls : (nextBalls || [])),
      cueBall: table.cueBall
        ? {
          ...(prev.cueBall || {}),
          ...table.cueBall,
          vx: 0,
          vy: 0,
          isMoving: false,
          visible: table.cueBall.visible !== false
        }
        : prev.cueBall,
      isAnimating: animating || snap.lifecycle === 'shot_in_flight',
      currentPlayer: shooter,
      gamePhase: phase,
      ballInHand: bih,
      scratchOccurred: scratch
    }));

    const h = host();
    const deferUi = presentationDeferred();
    // Push-out / foul / play-again must wait until balls stop (server settles early).
    if (!deferUi && h && typeof h.onDecision === 'function') {
      try {
        h.onDecision(snap.pendingDecision);
      } catch {
        /* isolate */
      }
    } else {
      void mapPendingDecisionToHostFlags(snap.pendingDecision);
    }

    if (h && typeof h.onGameplayProjection === 'function') {
      try {
        h.onGameplayProjection({
          lifecycle: getLifecycle(),
          shooter,
          phase,
          // Hold decision cards until flight finishes.
          pendingDecision: deferUi ? null : snap.pendingDecision,
          match: snap.match,
          pushOutAvailable: deferUi ? false : Boolean(snap.pushOutAvailable),
          scores: snap.scores || null,
          consecutiveFouls: snap.consecutiveFouls || snap.rules?.consecutiveFouls || null
        });
      } catch {
        /* isolate */
      }
    }

    if (!deferUi) maybeAnnounceTerminal(leanSnap);
  }

  function flushAimPreview(preview) {
    if (disposed || !preview || animating) return;
    if (!client?.isConnected?.()) return;
    const shooter = Number(leanSnap?.shooter) === 2 ? 2 : 1;
    if (shooter !== mySeat) return;
    lastAimSentAt = Date.now();
    pendingAimPreview = null;
    try {
      client.send({
        type: 'aim.update',
        angle: preview.angle,
        aimLocked: Boolean(preview.aimLocked),
        power: preview.power,
        english: preview.english,
        englishDirection: preview.englishDirection,
        showAimLine: preview.showAimLine !== false
      });
    } catch {
      /* ignore send errors */
    }
  }

  /** Presentation-only: shooter aim chrome for the other seat. */
  function publishAimPreview(preview) {
    if (disposed || animating || !preview) return;
    pendingAimPreview = preview;
    const wait = Math.max(0, 55 - (Date.now() - lastAimSentAt));
    if (aimFlushTimer) return;
    aimFlushTimer = setTimeout(() => {
      aimFlushTimer = null;
      flushAimPreview(pendingAimPreview);
    }, wait);
  }

  function waitCommandResult(commandId) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingCommands.delete(commandId);
        reject(new Error('command-timeout'));
      }, 20000);
      pendingCommands.set(commandId, (msg) => {
        clearTimeout(timer);
        pendingCommands.delete(commandId);
        resolve(msg);
      });
    });
  }

  async function sendCommand(type, payload = {}) {
    assertLive();
    if (!client.isConnected?.()) {
      await client.connectWs();
    }
    const commandId = nextCommandId(type.toLowerCase());
    const expectedStateVersion = Number(leanSnap?.stateVersion ?? 0);
    const envelope = {
      commandId,
      type,
      expectedStateVersion,
      payload: payload && typeof payload === 'object' ? payload : {}
    };
    const resultP = waitCommandResult(commandId);
    client.send({ type: 'command', command: envelope });
    const msg = await resultP;
    // BEGIN_SHOT command.result is already the settled table (physics ran on server).
    // Presentation must follow shot.began → local flight → shot.settled, not snap early.
    if (!(type === 'BEGIN_SHOT' && msg.shotBegan)) {
      if (msg.snapshot) leanSnap = msg.snapshot;
      if (msg.table && !animating) applyLean(null, msg.table, { forceTable: true });
    } else if (msg.shotBegan) {
      // Shooter: start flight from command.result if shot.began broadcast is delayed.
      handleShotBegan({
        type: 'shot.began',
        shotId: msg.shotBegan.shotId,
        strike: msg.shotBegan.strike,
        tableBefore: msg.shotBegan.tableBefore,
        snapshot: msg.shotBegan.snapshot
      });
      if (msg.shotSettled || msg.snapshot) {
        // Settle often arrives in the same result; buffer like shot.settled.
        pendingSettle = {
          shotId: msg.shotBegan.shotId,
          snapshot: msg.snapshot || msg.shotSettled?.snapshot || null,
          table: msg.table || msg.shotSettled?.table || null
        };
      }
    }
    return {
      ok: Boolean(msg.ok),
      reason: msg.reason || msg.dispatch?.reason || null,
      errors: msg.errors || msg.dispatch?.errors || null,
      snapshot: msg.snapshot || null,
      table: msg.table || null,
      shotBegan: msg.shotBegan || null,
      stateVersion: msg.snapshot?.stateVersion ?? leanSnap?.stateVersion
    };
  }

  function enqueue(fn) {
    const run = commandChain.then(fn, fn);
    commandChain = run.catch(() => {});
    return run;
  }

  function rejectToHost(result) {
    if (typeof onCommandRejected === 'function') {
      try {
        onCommandRejected(result);
      } catch {
        /* isolate */
      }
    }
    setGameState((prev) => ({ ...prev, isAnimating: false }));
    try {
      host()?.clearFlightRender?.();
    } catch {
      /* isolate */
    }
    animating = false;
    expectLocalFlight = false;
    activeShotId = null;
  }

  function applyAuthoritySettle(settle) {
    if (!settle) return;
    if (settle.snapshot) leanSnap = settle.snapshot;
    if (settle.table) applyLean(null, settle.table, { forceTable: true });
    animating = false;
    expectLocalFlight = false;
    activeShotId = null;
    pendingSettle = null;
    flightDone = false;
    publishHostFromAuthority({ clearFlight: true });
    // Fouls / push-out / play-again queued while the local flight was still painting.
    flushPresentationPlans();
  }

  function handleShotBegan(msg) {
    const shotId = msg.shotId || msg.strike?.shotId || null;
    // Ignore duplicate began for the same shot (command.result + broadcast).
    if (animating && shotId && activeShotId && shotId === activeShotId) {
      return;
    }
    // Keep any settlement popups that arrived before began; flush after settle.
    flightDone = false;
    animating = true;
    expectLocalFlight = true;
    activeShotId = shotId;
    // Prefer in-flight snapshot; do not adopt settled table until flight ends.
    if (msg.snapshot) leanSnap = msg.snapshot;
    if (msg.tableBefore && tableBallCount(msg.tableBefore) > 0) {
      leanTable = msg.tableBefore;
    }

    setGameState((prev) => ({ ...prev, isAnimating: true }));
    try {
      host()?.clearFlightRender?.();
    } catch {
      /* isolate */
    }

    if (cancelFlight) {
      cancelFlight();
      cancelFlight = null;
    }

    const tableBefore = msg.tableBefore || leanTable;
    const strike = { ...(msg.strike || {}), shotId: msg.shotId || msg.strike?.shotId };

    cancelFlight = playOnlineFlight({
      tableBefore,
      strike,
      onFrame: (flight) => {
        if (!animating) return;
        const h = host();
        if (h && typeof h.onFlightRender === 'function') {
          try {
            if (h.onFlightRender({
              cueBall: flight.cueBall,
              balls: flight.balls
            }) === true) {
              return;
            }
          } catch {
            /* fall through */
          }
        }
        setGameState((prev) => ({
          ...prev,
          cueBall: {
            ...(prev.cueBall || {}),
            ...(flight.cueBall || {}),
            isMoving: true
          },
          balls: Array.isArray(flight.balls) ? flight.balls.map((b) => ({ ...b })) : prev.balls,
          isAnimating: true
        }));
      },
      onDone: (result) => {
        cancelFlight = null;
        flightDone = true;
        if (pendingSettle) {
          applyAuthoritySettle(pendingSettle);
          return;
        }
        // Flight finished before settle (or failed) — keep animating until settle arrives.
        if (!result?.ok) {
          animating = false;
          setGameState((prev) => ({ ...prev, isAnimating: false }));
          try {
            host()?.clearFlightRender?.();
          } catch {
            /* isolate */
          }
        }
      }
    });
  }

  function handleMessage(msg) {
    if (disposed || !msg) return;

    if (msg.type === 'command.result' && msg.commandId) {
      const fn = pendingCommands.get(msg.commandId);
      if (fn) fn(msg);
      return;
    }

    if (msg.type === 'aim.update') {
      const fromSeat = Number(msg.seat);
      if (fromSeat === mySeat) return;
      const h = host();
      if (h && typeof h.onRemoteAim === 'function') {
        try {
          h.onRemoteAim({
            angle: msg.angle,
            aimLocked: msg.aimLocked,
            power: msg.power,
            english: msg.english,
            englishDirection: msg.englishDirection,
            showAimLine: msg.showAimLine
          });
        } catch {
          /* isolate */
        }
      }
      return;
    }

    if (msg.type === 'session.event') {
      if (msg.snapshot) leanSnap = msg.snapshot;
      const evType = msg.event?.type || '';
      const payload = msg.event?.payload || {};
      if (evType === 'game-complete' || evType === 'match-complete') {
        const isMatch = evType === 'match-complete';
        if (leanSnap) {
          leanSnap = {
            ...leanSnap,
            match: {
              ...(leanSnap.match || {}),
              wins: payload.wins || leanSnap.match?.wins,
              lastWinner: payload.terminal?.winner
                ?? payload.winner
                ?? leanSnap.match?.lastWinner,
              winner: payload.winner ?? leanSnap.match?.winner,
              complete: isMatch || Boolean(leanSnap.match?.complete)
            },
            lifecycle: isMatch ? 'match_complete' : 'game_complete'
          };
        }
      }
      // Same foul/warning/decision/terminal plans as offline presentation bridge.
      // Only defer while a local flight is actually painting — never leave
      // expectLocalFlight stuck true after a late decision-required/resolved.
      const plans = plansFromSessionEvent({
        event: msg.event,
        leanSnapshot: leanSnap,
        names: resolveNames()
      });
      const inFlight = animating || Boolean(activeShotId && !flightDone);
      const isPostShot = POST_SHOT_PRESENTATION_EVENTS.has(evType);
      const shouldDefer = isPostShot && inFlight;
      if (shouldDefer) expectLocalFlight = true;
      queuePresentationPlans(plans, { forceDefer: shouldDefer });

      if (evType === 'decision-resolved' && !inFlight) {
        expectLocalFlight = false;
        // Drop any stale decision-card plans queued from the prior settle.
        pendingPresentationPlans = pendingPresentationPlans.filter(
          (p) => p?.kind !== 'decision-card'
        );
        // If plans were deferred somehow, flush return/accept splashes now.
        flushPresentationPlans();
        // Avoid a same-tick "X's turn" splash overwriting "Shot returned".
        try {
          host()?.suppressNextTurnSplash?.();
        } catch {
          /* isolate */
        }
        publishHostFromAuthority({ clearFlight: true });
        return;
      }
      if (evType === 'decision-required' && !shouldDefer) {
        publishHostFromAuthority();
      }
      return;
    }

    if (msg.type === 'push_out.declare') {
      const fromSeat = Number(msg.seat);
      if (fromSeat === mySeat) return;
      const h = host();
      if (h && typeof h.onRemotePushOutDeclare === 'function') {
        try {
          h.onRemotePushOutDeclare(msg.active !== false);
        } catch {
          /* isolate */
        }
      }
      return;
    }

    if (msg.type === 'room.joined' || msg.type === 'match.started' || msg.type === 'room.state') {
      applyLean(msg.snapshot || null, msg.table || null, { forceTable: true });
      if (msg.snapshot || msg.table) publishHostFromAuthority({ clearFlight: true });
      return;
    }

    if (msg.type === 'session.update') {
      applyLean(msg.snapshot || null, msg.table || null, { forceTable: false });
      if (!animating) publishHostFromAuthority();
      else if (msg.snapshot) {
        // Keep shooter/phase HUD current without snapping balls mid-flight.
        const shooter = Number(msg.snapshot.shooter) === 2 ? 2 : 1;
        setGameState((prev) => ({
          ...prev,
          currentPlayer: shooter,
          gamePhase: mapHostPhase(msg.snapshot) === 'end'
            ? 'end'
            : (msg.snapshot.phase === 'play' ? 'play' : (msg.snapshot.phase || prev.gamePhase))
        }));
      }
      return;
    }

    if (msg.type === 'shot.began') {
      handleShotBegan(msg);
      return;
    }

    if (msg.type === 'shot.settled') {
      const settle = {
        shotId: msg.shotId || null,
        snapshot: msg.snapshot || null,
        table: msg.table || null
      };
      // Buffer authority table until local flight finishes — applying leanSnap here
      // used to flip lifecycle off shot_in_flight and blank the animation.
      if (animating && !flightDone) {
        pendingSettle = settle;
        return;
      }
      if (cancelFlight) {
        cancelFlight();
        cancelFlight = null;
      }
      applyAuthoritySettle(settle);
    }
  }

  const unsub = client.subscribe(handleMessage);

  // Seed presentation from room match payload.
  publishHostFromAuthority({ clearFlight: true });

  function submitShotIntent(intent) {
    const { strikeKind: _drop, ...safe } = intent || {};
    void _drop;
    return enqueue(() => sendCommand('SUBMIT_SHOT_INTENT', { ...safe }));
  }

  function beginShot() {
    return enqueue(() => sendCommand('BEGIN_SHOT', {}));
  }

  /**
   * Sync-shaped for SimplePoolGame: queues on the command chain (after any
   * placeCue/setCall) and returns { ok: true } immediately. Rejections surface
   * via onCommandRejected + clearing isAnimating.
   */
  function commitAndBeginShot(intent) {
    assertLive();
    const { strikeKind: _drop, ...safe } = intent || {};
    void _drop;
    enqueue(async () => {
      try {
        // Ensure cue is committed before BEGIN (server rejects BIH without placement).
        const snap = getSnapshot();
        const cue = snap?.table?.cueBall;
        const needsPlace = Boolean(cue?.ballInHand) && !cue?.placementCommitted;
        const breakKitchen = snap?.rules?.phase === 'break' && !cue?.placementCommitted;
        if (needsPlace || breakKitchen) {
          const kitchen = needsPlace
            ? (cue?.region === 'kitchen' || snap?.rules?.phase === 'break')
            : true;
          const placed = await sendCommand('PLACE_CUE', {
            x: cue?.x,
            y: cue?.y,
            region: kitchen ? 'kitchen' : (cue?.region || 'anywhere')
          });
          if (!placed.ok && needsPlace) {
            rejectToHost(placed);
            return placed;
          }
        }
        const a = await sendCommand('SUBMIT_SHOT_INTENT', { ...safe });
        if (!a.ok) {
          rejectToHost(a);
          return a;
        }
        // Gate popups before BEGIN returns — server settlement events arrive first.
        expectLocalFlight = true;
        const b = await sendCommand('BEGIN_SHOT', {});
        if (!b.ok) {
          expectLocalFlight = false;
          rejectToHost(b);
          return b;
        }
        return b;
      } catch (err) {
        rejectToHost({
          ok: false,
          reason: err?.message || 'command-failed',
          errors: [err?.message || String(err)]
        });
        return { ok: false, reason: err?.message || 'command-failed' };
      }
    });
    return { ok: true, deferred: true };
  }

  function placeCue(x, y, opts = {}) {
    assertLive();
    enqueue(async () => {
      const result = await sendCommand('PLACE_CUE', {
        x,
        y,
        region: opts.region,
        requireBallInHand: opts.requireBallInHand
      });
      // Soft-fail: break placement can race; commitAndBeginShot re-tries before BEGIN.
      if (result.ok && !animating) publishHostFromAuthority();
      return result;
    });
    return { ok: true, deferred: true };
  }

  function setCall(ballId, pocketId) {
    assertLive();
    enqueue(async () => {
      const result = await sendCommand('SET_CALL', { ballId, pocketId });
      // Soft-fail — missing call is enforced by intent/rules, not by aborting the chain.
      return result;
    });
    return { ok: true, deferred: true };
  }

  function resolveDecision(option, extra = {}) {
    assertLive();
    const pending = leanSnap?.pendingDecision;
    const to = Number(pending?.toPlayer);
    // Only the seat named by pending.toPlayer may resolve (UI + client guard).
    if (to === 1 || to === 2) {
      if (to !== mySeat) {
        return { ok: false, reason: 'not-your-decision' };
      }
    }
    enqueue(async () => {
      // Re-read pending at send time — settle may have refreshed the id/version.
      const livePending = leanSnap?.pendingDecision || pending;
      const result = await sendCommand('RESOLVE_DECISION', {
        decisionId: extra.decisionId ?? livePending?.id,
        option,
        ...extra
      });
      expectLocalFlight = false;
      animating = false;
      if (!result.ok) {
        rejectToHost(result);
        // Restore decision card from authority (optimistic local clear must not stick).
        publishHostFromAuthority({ clearFlight: true });
        return result;
      }
      pendingPresentationPlans = pendingPresentationPlans.filter(
        (p) => p?.kind !== 'decision-card'
      );
      publishHostFromAuthority({ clearFlight: true });
      return result;
    });
    return { ok: true, deferred: true };
  }

  /** Presentation-only: tell the other seat a push-out was declared before the stroke. */
  function publishPushOutDeclare(active) {
    if (disposed || !client?.isConnected?.()) return;
    try {
      client.send({ type: 'push_out.declare', active: Boolean(active) });
    } catch {
      /* ignore */
    }
  }

  const human = {
    version: REMOTE_RUNTIME_VERSION,
    seat: mySeat,
    getSnapshot,
    submitShotIntent,
    beginShot,
    commitAndBeginShot,
    placeCue,
    setCall,
    resolveDecision,
    requestLocalRestart: () => ({ ok: false, reason: 'online-no-local-restart' }),
    subscribe: () => () => {},
    dispose: () => {},
    isDisposed: () => disposed,
    canAct: () => {
      if (disposed) return false;
      const life = getLifecycle();
      return life === 'rack_active' || life === 'intent_accepted' || life === 'awaiting_decision';
    }
  };

  function humanForSeat(_seat) {
    return human;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    pendingPresentationPlans = [];
    if (aimFlushTimer) {
      clearTimeout(aimFlushTimer);
      aimFlushTimer = null;
    }
    try {
      unsub?.();
    } catch {
      /* ignore */
    }
    if (cancelFlight) {
      try {
        cancelFlight();
      } catch {
        /* ignore */
      }
      cancelFlight = null;
    }
    pendingCommands.clear();
  }

  return {
    version: REMOTE_RUNTIME_VERSION,
    engineMode: 'online-remote',
    human,
    human2: null,
    ai: null,
    bridge: null,
    humanForSeat,
    publishAimPreview,
    publishPushOutDeclare,
    attachPresentation: () => {},
    isStarted: () => Boolean(leanSnap),
    isDisposed: () => disposed,
    dispose,
    getSnapshot,
    getLifecycle,
    getRenderProjection: () => null,
    getAnimationOwnerId: () => null
  };
}
