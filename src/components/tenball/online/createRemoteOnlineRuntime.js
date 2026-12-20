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
    onePocket: leanSnap?.onePocket || null,
    rules: {
      shooter: leanSnap?.shooter ?? 1,
      phase: leanSnap?.phase || 'break',
      ballInHand: leanSnap?.ballInHand || null,
      pushOut: { available: Boolean(leanSnap?.pushOutAvailable) },
      scores: leanSnap?.scores || null,
      consecutiveFouls: leanSnap?.consecutiveFouls || null,
      onePocket: leanSnap?.onePocket || null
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
 * @param {boolean} [args.spectator]  read-only viewer: never sends commands/aim
 */
export function createRemoteOnlineRuntime({
  client,
  seat,
  spectator = false,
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
  let settleWaitTimer = null;
  let pendingAimPreview = null;
  let lastAimSentAt = 0;
  let pendingPresentationPlans = [];
  let activeShotId = null;
  let lastPhysicsFailure = null;
  /** Server settles before shot.began arrives — defer popups until local flight ends. */
  let expectLocalFlight = false;
  const pendingCommands = new Map();
  let commandChain = Promise.resolve();
  // Spectators use seat 0 so every shooter / decision belongs to "the other seat".
  const mySeat = spectator ? 0 : (Number(seat) === 2 ? 2 : 1);
  const POST_SHOT_PRESENTATION_EVENTS = new Set([
    'settlement-committed',
    'decision-required',
    'decision-resolved',
    'game-complete',
    'match-complete',
    'rules-evaluated'
  ]);
  /** Post-shot cards that must wait for local flight (not rack-start choose-pocket). */
  const POST_SHOT_DECISION_KINDS = new Set([
    'illegal-pocket-accept',
    'illegal_pocket',
    'illegal_table',
    'push-out-accept-return',
    'push_out_choice',
    'push-out',
    'illegal-break-rerack',
    'opening-break-violation',
    'deliberate-foul-choice'
  ]);
  const seatNames = {
    1: (names?.[1] || '').trim() || 'Player 1',
    2: (names?.[2] || '').trim() || 'Player 2'
  };

  function isPostShotDecision(decision) {
    const kind = decision?.kind || decision?.type || '';
    return POST_SHOT_DECISION_KINDS.has(kind);
  }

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
    // Turn / foul plans own the handoff copy — block the currentPlayer effect duplicate.
    if (plans.some((p) => p?.tipId === 'turn-switch' || p?.tone === 'turn' || p?.kind === 'foul')) {
      try {
        host()?.suppressNextTurnSplash?.();
      } catch {
        /* isolate */
      }
    }
    applyRemotePresentationPlans(plans, host());
  }

  /** Hold post-shot popups until this client has finished (or timed out) local flight. */
  function armFlightExpectTimeout() {
    clearSettleWaitTimer();
    settleWaitTimer = setTimeout(() => {
      settleWaitTimer = null;
      if (animating) return;
      if (pendingSettle) {
        applyAuthoritySettle(pendingSettle);
        return;
      }
      if (expectLocalFlight) {
        expectLocalFlight = false;
        flushPresentationPlans();
        publishHostFromAuthority({ clearFlight: true });
      }
    }, 2500);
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
    // Settle often arrives before shot.began on the non-shooting seat. Freeze
    // turn chrome / resting table until local flight finishes so "X's turn"
    // cannot beat the moving balls.
    const deferTurn = !clearFlight && presentationDeferred();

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
      // While a flight is owed, do not snap to the settled rack (rewind flash).
      balls: deferTurn
        ? prev.balls
        : (nextBalls && nextBalls.length > 0
          ? nextBalls.map((b) => ({ ...b }))
          : (Array.isArray(prev.balls) && prev.balls.length ? prev.balls : (nextBalls || []))),
      cueBall: deferTurn
        ? prev.cueBall
        : (table.cueBall
          ? {
            ...(prev.cueBall || {}),
            ...table.cueBall,
            vx: 0,
            vy: 0,
            isMoving: false,
            visible: table.cueBall.visible !== false
          }
          : prev.cueBall),
      isAnimating: animating || snap.lifecycle === 'shot_in_flight' || deferTurn,
      currentPlayer: deferTurn ? prev.currentPlayer : shooter,
      gamePhase: deferTurn ? prev.gamePhase : phase,
      ballInHand: deferTurn ? prev.ballInHand : bih,
      scratchOccurred: deferTurn ? prev.scratchOccurred : scratch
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
          consecutiveFouls: snap.consecutiveFouls || snap.rules?.consecutiveFouls || null,
          onePocket: snap.onePocket || snap.rules?.onePocket || null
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
        showAimLine: preview.showAimLine !== false,
        calledBall: preview.calledBall ?? null,
        calledPocket: preview.calledPocket ?? null,
        callCleared: Boolean(preview.callCleared),
        isPushOut: Boolean(preview.isPushOut)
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
    // Pause the deadline while the tab is hidden — Chrome freezes timers / WS in
    // background, which was causing command-timeout right after un-minimize.
    return new Promise((resolve, reject) => {
      const BUDGET_MS = 25000;
      const WAKE_GRACE_MS = 8000;
      let remaining = BUDGET_MS;
      let sliceStart = Date.now();
      let timer = null;
      let done = false;

      const cleanup = () => {
        if (timer != null) clearTimeout(timer);
        timer = null;
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', onVisibility);
        }
      };

      const finish = (fn, arg) => {
        if (done) return;
        done = true;
        cleanup();
        pendingCommands.delete(commandId);
        fn(arg);
      };

      const arm = () => {
        if (done) return;
        if (typeof document !== 'undefined' && document.hidden) return;
        if (timer != null) clearTimeout(timer);
        sliceStart = Date.now();
        const wait = Math.max(remaining, 0);
        timer = setTimeout(() => {
          finish(reject, new Error('command-timeout'));
        }, wait);
      };

      const onVisibility = () => {
        if (typeof document === 'undefined') return;
        if (document.hidden) {
          remaining -= Date.now() - sliceStart;
          if (timer != null) clearTimeout(timer);
          timer = null;
          return;
        }
        // Fresh budget slice after wake so a shot right after un-minimize can finish.
        remaining = Math.max(remaining, WAKE_GRACE_MS);
        arm();
      };

      pendingCommands.set(commandId, (msg) => finish(resolve, msg));
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onVisibility);
      }
      arm();
    });
  }

  function rejectAllPendingCommands(reason) {
    const errMsg = reason || 'connection-reset';
    for (const [id, fn] of [...pendingCommands.entries()]) {
      pendingCommands.delete(id);
      try {
        // Resolvers expect a command.result-shaped object; reject via thrown path
        // by calling with ok:false so commitAndBeginShot unlocks the host.
        fn({
          ok: false,
          reason: errMsg,
          errors: [errMsg],
          commandId: id
        });
      } catch {
        /* isolate */
      }
    }
  }

  async function ensureCommandChannel() {
    if (client.isConnected?.()) return false;
    await client.connectWs();
    // Re-subscribe completes on hello; wait briefly for room.joined.
    await new Promise((r) => setTimeout(r, 120));
    return true;
  }

  async function sendCommand(type, payload = {}) {
    assertLive();
    if (spectator) return { ok: false, reason: 'spectator-read-only' };
    await ensureCommandChannel();
    const commandId = nextCommandId(type.toLowerCase());
    const expectedStateVersion = Number(leanSnap?.stateVersion ?? 0);
    const envelope = {
      commandId,
      type,
      expectedStateVersion,
      payload: payload && typeof payload === 'object' ? payload : {}
    };
    const resultP = waitCommandResult(commandId);
    try {
      if (typeof client.sendReliable === 'function') {
        await client.sendReliable({ type: 'command', command: envelope });
      } else {
        client.send({ type: 'command', command: envelope });
      }
    } catch (err) {
      pendingCommands.delete(commandId);
      throw err;
    }
    const msg = await resultP;
    // BEGIN_SHOT command.result arrives before server physics (shot.began only).
    // Presentation: local flight from began → apply authority on shot.settled.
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
      // Only authority post-physics settle — never treat pre-physics snapshot as settle
      // (server now replies before runPhysicsUntilRest so long racks don't command-timeout).
      if (msg.shotSettled) {
        pendingSettle = {
          shotId: msg.shotBegan.shotId,
          snapshot: msg.shotSettled.snapshot || null,
          table: msg.shotSettled.table || null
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

  let lastAppliedSettleVersion = -1;
  const appliedSettleShots = new Set();

  function applyAuthoritySettle(settle) {
    if (!settle) return;
    const version = Number(settle.snapshot?.stateVersion);
    if (Number.isFinite(version) && version < lastAppliedSettleVersion) return;
    if (settle.shotId && activeShotId && settle.shotId !== activeShotId && !settle.terminated) return;
    if (settle.shotId && appliedSettleShots.has(settle.shotId) && !settle.terminated
      && Number.isFinite(version) && version <= lastAppliedSettleVersion) return;
    if (Number.isFinite(version)) lastAppliedSettleVersion = version;
    if (settle.shotId) {
      appliedSettleShots.add(settle.shotId);
      if (appliedSettleShots.size > 32) {
        appliedSettleShots.delete(appliedSettleShots.values().next().value);
      }
    }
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

  function clearSettleWaitTimer() {
    if (settleWaitTimer) {
      clearTimeout(settleWaitTimer);
      settleWaitTimer = null;
    }
  }

  function handleShotBegan(msg) {
    const shotId = msg.shotId || msg.strike?.shotId || null;
    // Ignore duplicate began for the same shot (command.result + broadcast).
    if (animating && shotId && activeShotId && shotId === activeShotId) {
      return;
    }
    clearSettleWaitTimer();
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
    // Non-shooter often receives settle before/with began — slight catch-up closes the gap.
    const shooterSeat = Number(leanSnap?.rules?.shooter ?? leanSnap?.shooter) === 2 ? 2 : 1;
    const isSpectatorFlight = mySeat != null && shooterSeat !== mySeat;
    const catchUp = isSpectatorFlight && Boolean(pendingSettle) ? 2 : 1;

    cancelFlight = playOnlineFlight({
      tableBefore,
      strike,
      framesPerTick: catchUp,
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
        // session.update may have carried settle with no shot.settled frame left.
        if (expectLocalFlight && leanSnap) {
          applyAuthoritySettle({
            shotId: activeShotId,
            snapshot: leanSnap,
            table: leanTable
          });
          return;
        }
        // Flight finished before settle (or failed) — keep animating until settle arrives.
        if (!result?.ok) {
          animating = false;
          expectLocalFlight = false;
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
            showAimLine: msg.showAimLine,
            calledBall: msg.calledBall,
            calledPocket: msg.calledPocket,
            callCleared: msg.callCleared,
            isPushOut: Boolean(msg.isPushOut)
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
      // settlement-committed / illegal-pocket decision-required often arrive BEFORE
      // shot.began on the opposite seat — hold those until local flight ends.
      const plans = plansFromSessionEvent({
        event: msg.event,
        leanSnapshot: leanSnap,
        names: resolveNames()
      });
      const inFlight = animating
        || Boolean(activeShotId && !flightDone)
        || expectLocalFlight
        || Boolean(pendingSettle);
      const isPostShot = POST_SHOT_PRESENTATION_EVENTS.has(evType);
      const decisionPayload = payload?.decision || leanSnap?.pendingDecision || null;
      const choosePocketEvent = (
        (decisionPayload?.kind || payload?.kind || '') === 'choose-pocket'
      );
      // Illegal-pocket / push-out / etc. racing ahead of began (choose-pocket excluded).
      const decisionRacedAhead = evType === 'decision-required'
        && isPostShotDecision(decisionPayload)
        && !animating
        && !activeShotId;
      const settleBeforeBegan = (
        evType === 'settlement-committed'
        || evType === 'rules-evaluated'
        || evType === 'game-complete'
        || evType === 'match-complete'
        || decisionRacedAhead
      ) && !animating && !activeShotId;
      // Rack-start choose-pocket must never wait on a stroke flight.
      const shouldDefer = !choosePocketEvent && ((isPostShot && inFlight) || settleBeforeBegan);
      if (shouldDefer) {
        expectLocalFlight = true;
        if (settleBeforeBegan) armFlightExpectTimeout();
      }
      queuePresentationPlans(plans, { forceDefer: shouldDefer });

      if (evType === 'decision-resolved' && (!shouldDefer || choosePocketEvent)) {
        expectLocalFlight = false;
        clearSettleWaitTimer();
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
      // Never publish an illegal-pocket / push-out card while a stroke is owed or painting.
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
      const prevLife = leanSnap?.lifecycle || null;
      const prevShooter = Number(leanSnap?.rules?.shooter) === 2 ? 2 : 1;
      const incoming = msg.snapshot || null;
      const nextShooter = Number((incoming || leanSnap)?.rules?.shooter) === 2 ? 2 : 1;
      const nextLife = incoming?.lifecycle || leanSnap?.lifecycle || null;
      const isNextGame = Boolean(
        msg.nextGame
        || msg.commandType === 'START_NEXT_GAME'
        || (prevLife === 'game_complete' && nextLife === 'rack_active')
      );

      // Race / best-of re-rack: force the new table and clear end-of-rack gates.
      if (isNextGame) {
        clearSettleWaitTimer();
        animating = false;
        expectLocalFlight = false;
        pendingSettle = null;
        activeShotId = null;
        flightDone = false;
        lastTerminalKey = null;
        applyLean(incoming, msg.table || null, { forceTable: true });
        publishHostFromAuthority({ clearFlight: true });
        return;
      }

      applyLean(incoming, msg.table || null, { forceTable: false });
      // While balls are moving (or settle raced ahead of began), do NOT patch
      // currentPlayer — that fired the turn splash before flight ended for spectators.
      if (animating || expectLocalFlight || pendingSettle) {
        // Keep the freshest settle payload for applyAuthoritySettle after flight.
        if ((animating || expectLocalFlight) && (incoming || msg.table)) {
          pendingSettle = {
            shotId: pendingSettle?.shotId || incoming?.lastShotId || activeShotId || null,
            snapshot: incoming || pendingSettle?.snapshot || leanSnap,
            table: msg.table || pendingSettle?.table || leanTable
          };
        }
        return;
      }
      // Authority advanced the shooter before shot.began — hold turn until flight.
      if (incoming && nextShooter !== prevShooter) {
        expectLocalFlight = true;
        pendingSettle = {
          shotId: incoming?.lastShotId || null,
          snapshot: incoming,
          table: msg.table || leanTable
        };
        armFlightExpectTimeout();
        return;
      }
      publishHostFromAuthority();
      return;
    }

    if (msg.type === 'shot.began') {
      handleShotBegan(msg);
      return;
    }

    if (msg.type === 'match.terminated') {
      if (cancelFlight) {
        cancelFlight();
        cancelFlight = null;
      }
      animating = false;
      expectLocalFlight = false;
      pendingSettle = null;
      setGameState((prev) => ({ ...prev, isAnimating: false }));
      try {
        host()?.offerTableTip?.(
          'physics-fault',
          'The match ended because the shot could not be recovered. No winner was recorded.',
          { repeat: true }
        );
      } catch {
        /* presentation only */
      }
      return;
    }

    if (msg.type === 'room.closed') {
      if (cancelFlight) {
        cancelFlight();
        cancelFlight = null;
      }
      animating = false;
      expectLocalFlight = false;
      pendingSettle = null;
      setGameState((prev) => ({ ...prev, isAnimating: false }));
      try {
        host()?.offerTableTip?.(
          'room-closed',
          msg.reason === 'finished-expired'
            ? 'This finished table expired. Return to the lobby to start another match.'
            : 'This table is no longer available. Return to the lobby.',
          { repeat: true }
        );
      } catch {
        /* presentation only */
      }
      return;
    }

    if (msg.type === 'shot.settled') {
      const settle = {
        shotId: msg.shotId || null,
        snapshot: msg.snapshot || null,
        table: msg.table || null,
        physicsError: msg.physicsError || null,
        physicsOk: msg.physicsOk ?? null,
        recovered: Boolean(msg.recovered),
        recoveryError: msg.recoveryError || null,
        failureKind: msg.failureKind || null,
        terminated: Boolean(msg.terminated),
        lifecycle: msg.lifecycle || msg.snapshot?.lifecycle || null
      };
      if (msg.physicsOk === false || msg.physicsError || msg.terminated) {
        lastPhysicsFailure = {
          shotId: msg.shotId || null,
          physicsError: msg.physicsError || 'physics-failed',
          recovered: Boolean(msg.recovered),
          recoveryError: msg.recoveryError || null,
          failureKind: msg.failureKind || null,
          terminated: Boolean(msg.terminated),
          lifecycle: msg.lifecycle || msg.snapshot?.lifecycle || null
        };
        let tip = 'The shot could not be completed.';
        if (msg.terminated) {
          tip = 'The match ended because the shot could not be recovered. No winner was recorded.';
        } else if (msg.recovered && msg.failureKind === 'settlement-fault') {
          tip = 'The shot result could not be applied. The table was restored to its position before that shot.';
        } else if (msg.recovered) {
          tip = 'The shot could not be simulated. The table was restored to its position before that shot.';
        } else if (msg.recoveryError) {
          tip = 'The shot could not be recovered. The match is paused.';
        }
        try {
          host()?.offerTableTip?.('physics-fault', tip, { repeat: true });
        } catch {
          /* presentation only */
        }
      }
      // Buffer until local flight finishes. Also buffer when settled arrives
      // BEFORE began (common on the non-shooting seat) so we don't apply the
      // next shooter / turn splash while the break is still animating.
      if (animating && !flightDone) {
        pendingSettle = settle;
        return;
      }
      if (!animating && !flightDone) {
        pendingSettle = settle;
        expectLocalFlight = true;
        // If began never shows up, still apply so the table cannot soft-lock.
        armFlightExpectTimeout();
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

  // After a minimize / sleep, WS often drops. Wake → reconnect and drop stale waiters
  // so Shoot is not stuck on command-timeout from a dead socket.
  const onTabVisible = () => {
    if (disposed) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (client.isConnected?.()) return;
    // Unlock any in-flight command waiters; commitAndBeginShot will surface ok:false.
    rejectAllPendingCommands('connection-reset');
    ensureCommandChannel().catch(() => {
      /* reconnect may still be in backoff */
    });
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onTabVisible);
  }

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
          const placeX = Number(cue?.x ?? leanTable?.cueBall?.x);
          const placeY = Number(cue?.y ?? leanTable?.cueBall?.y);
          if (!Number.isFinite(placeX) || !Number.isFinite(placeY)) {
            const bad = {
              ok: false,
              reason: 'place-cue-requires-finite-x-y',
              errors: ['place-cue-requires-finite-x-y']
            };
            if (needsPlace) {
              rejectToHost(bad);
              return bad;
            }
          } else {
            const placed = await sendCommand('PLACE_CUE', {
              x: placeX,
              y: placeY,
              region: kitchen ? 'kitchen' : (cue?.region || 'anywhere')
            });
            if (!placed.ok && needsPlace) {
              rejectToHost(placed);
              return placed;
            }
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
        // sendCommand should start local flight via shotBegan. If it did not,
        // unlock the host — otherwise SPG stays on "Sending shot…" forever.
        if (!animating) {
          if (b.shotBegan) {
            handleShotBegan({
              type: 'shot.began',
              shotId: b.shotBegan.shotId,
              strike: b.shotBegan.strike,
              tableBefore: b.shotBegan.tableBefore,
              snapshot: b.shotBegan.snapshot
            });
            // Post-physics settle only (shot.settled broadcast or embedded shotSettled).
            // Pre-physics snapshot on command.result must not become pendingSettle.
            if (b.shotSettled) {
              pendingSettle = {
                shotId: b.shotBegan.shotId,
                snapshot: b.shotSettled.snapshot || null,
                table: b.shotSettled.table || null
              };
            }
          }
          if (!animating) {
            expectLocalFlight = false;
            rejectToHost({
              ok: false,
              reason: 'shot-began-missing',
              errors: ['shot-began-missing']
            });
            return { ok: false, reason: 'shot-began-missing' };
          }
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
    if (!Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) {
      return { ok: false, reason: 'place-cue-requires-finite-x-y', errors: ['place-cue-requires-finite-x-y'] };
    }
    enqueue(async () => {
      const result = await sendCommand('PLACE_CUE', {
        x: Number(x),
        y: Number(y),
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
    if (disposed || spectator) return;
    const payload = { type: 'push_out.declare', active: Boolean(active) };
    try {
      if (typeof client?.sendReliable === 'function') {
        void client.sendReliable(payload).catch(() => {
          try { client.send?.(payload); } catch { /* ignore */ }
        });
        return;
      }
      if (!client?.isConnected?.()) return;
      client.send(payload);
    } catch {
      /* ignore */
    }
  }

  /**
   * Local SPG calls this after a non-clinching rack win (race / best-of).
   * Sync API: returns immediately; server START_NEXT_GAME lands via command.result / session.update.
   */
  function requestPlayAgainNextGame(_payload = {}) {
    assertLive();
    if (spectator) return { ok: false, reason: 'spectator-read-only' };
    const life = leanSnap?.lifecycle;
    if (life === 'match_complete' || leanSnap?.match?.complete) {
      return { ok: false, reason: 'match-complete-use-rematch' };
    }
    if (
      life === 'rack_active'
      || life === 'intent_accepted'
      || life === 'awaiting_decision'
    ) {
      return { ok: true, already: true };
    }
    void enqueue(async () => {
      try {
        await ensureCommandChannel();
        const commandId = nextCommandId('next_game');
        const resultP = waitCommandResult(commandId);
        if (typeof client.sendReliable === 'function') {
          await client.sendReliable({
            type: 'match.next_game',
            commandId
          });
        } else {
          client.send({
            type: 'match.next_game',
            commandId
          });
        }
        const msg = await resultP;
        if (msg?.ok) {
          lastTerminalKey = null;
          if (msg.snapshot) leanSnap = msg.snapshot;
          if (msg.table) applyLean(null, msg.table, { forceTable: true });
          publishHostFromAuthority({ clearFlight: true });
        }
      } catch {
        /* isolate — peer may still advance the rack */
      }
    });
    return { ok: true, pending: true };
  }

  const bridge = {
    requestPlayAgainNextGame,
    applyCoinFlipBreaker: (breakerSeat) => requestPlayAgainNextGame({ breakerSeat })
  };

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
      if (disposed || spectator) return false;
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
    clearSettleWaitTimer();
    if (aimFlushTimer) {
      clearTimeout(aimFlushTimer);
      aimFlushTimer = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onTabVisible);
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
    bridge,
    humanForSeat,
    publishAimPreview,
    publishPushOutDeclare,
    attachPresentation: () => {},
    isStarted: () => Boolean(leanSnap),
    isDisposed: () => disposed,
    dispose,
    getSnapshot,
    getLifecycle,
    getLastPhysicsFailure: () => (lastPhysicsFailure ? { ...lastPhysicsFailure } : null),
    getRenderProjection: () => null,
    getAnimationOwnerId: () => null
  };
}
