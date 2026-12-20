/**
 * Stage D/E — proxy player commands into the room's GameSession.
 * Actor is always the authenticated userId (never client-supplied).
 * BEGIN_SHOT captures resolved strike before physics for dual-client sync.
 */
import { loadSessionApi } from './sessionImport.js';
import {
  leanSessionSnapshot,
  leanTableBalls,
  leanTableFromRaw,
  leanResolvedStrike
} from './snapshotView.js';

const PLAYER_COMMAND_ALLOW = new Set([
  'SUBMIT_SHOT_INTENT',
  'BEGIN_SHOT',
  'PLACE_CUE',
  'SET_CALL',
  'RESOLVE_DECISION'
]);

/**
 * @param {object} room
 * @param {string} userId
 * @param {{ commandId: string, type: string, expectedStateVersion: number, payload?: object }} command
 */
export async function dispatchPlayerCommand(room, userId, command) {
  if (!room?.session) {
    return { ok: false, reason: 'match-not-started' };
  }
  if (!userId) {
    return { ok: false, reason: 'user-required' };
  }
  const seat = room.seats.find((s) => s.userId === String(userId));
  if (!seat) {
    return { ok: false, reason: 'not-a-seat' };
  }
  if (!command || typeof command !== 'object') {
    return { ok: false, reason: 'invalid-command' };
  }
  if (!PLAYER_COMMAND_ALLOW.has(command.type)) {
    return { ok: false, reason: 'command-not-allowed', type: command.type };
  }

  const api = await loadSessionApi();
  const { createCommandEnvelope } = api;
  let envelope;
  try {
    envelope = createCommandEnvelope({
      commandId: String(command.commandId || ''),
      type: command.type,
      expectedStateVersion: Number(command.expectedStateVersion),
      payload: command.payload && typeof command.payload === 'object'
        ? command.payload
        : {}
    });
  } catch (err) {
    return {
      ok: false,
      reason: 'invalid-envelope',
      errors: [err?.message || String(err)]
    };
  }

  const result = room.session.dispatch(envelope, {
    actorId: String(userId),
    allowSystem: false,
    adapter: 'play-pool-mp'
  });

  let shotBegan = null;

  // BEGIN_SHOT: return began immediately — do NOT block on physics here.
  // Clients time out waiting for command.result; long One Pocket racks were
  // hitting command-timeout while runPhysicsUntilRest was still running.
  // roomHub runs physics after sending result + shot.began, then shot.settled.
  if (result.ok && command.type === 'BEGIN_SHOT') {
    const mid = room.session.getSnapshot();
    const lrs = mid.lastResolvedStrike;
    shotBegan = {
      shotId: lrs?.shotId || result.shotId || null,
      strike: leanResolvedStrike(lrs),
      tableBefore: leanTableFromRaw(lrs?.tableBefore) || leanTableBalls(room.session),
      snapshot: leanSessionSnapshot(room.session)
    };
  }

  room.updatedAt = Date.now();
  const snapshot = leanSessionSnapshot(room.session);
  const table = leanTableBalls(room.session);

  return {
    ok: Boolean(result.ok),
    reason: result.ok ? null : (result.reason || 'command-rejected'),
    errors: result.errors || null,
    physicsError: null,
    physicsOk: null,
    dispatch: result,
    snapshot,
    table,
    shotBegan,
    // Settled payload is filled by runBeginShotPhysics after command.result is sent.
    shotSettled: null,
    needsPhysics: Boolean(shotBegan)
  };
}

/**
 * Finish a BEGIN_SHOT after command.result + shot.began were already sent.
 * @param {object} room
 * @param {{ shotId?: string|null }} [began]
 */
export async function runBeginShotPhysics(room, began = null) {
  let physicsError = null;
  let physicsResult = null;
  try {
    if (typeof room?.session?.runPhysicsUntilRest === 'function') {
      physicsResult = room.session.runPhysicsUntilRest();
    }
  } catch (err) {
    physicsError = err?.message || String(err);
  }

  let physicsOk = physicsResult ? Boolean(physicsResult.ok) : (physicsError ? false : null);
  if (physicsResult && !physicsResult.ok && !physicsError) {
    physicsError = physicsResult.reason || 'physics-failed';
  }

  let recovered = false;
  let recoveryError = null;
  let failureKind = null;
  let terminated = false;
  const readLifecycle = () => (
    typeof room?.session?.getLifecycle === 'function'
      ? room.session.getLifecycle()
      : room?.session?.getSnapshot?.()?.lifecycle
  );

  let lifecycle = readLifecycle();
  if (physicsError && lifecycle === 'shot_in_flight'
    && typeof room.session.reportSimulationException === 'function') {
    // An exception escaped before the session recorded a simulation fault.
    failureKind = 'simulation-exception';
    room.session.reportSimulationException('simulation-exception');
    lifecycle = readLifecycle();
  }

  if (physicsOk === false && lifecycle === 'simulation_fault') {
    failureKind = failureKind || 'simulation-fault';
    const recovery = await recoverFault(room, 'ACK_SIMULATION_FAULT', 'simulation_fault');
    recovered = recovery.ok;
    recoveryError = recovery.ok ? null : recovery.reason;
  } else if (lifecycle === 'settlement_fault') {
    failureKind = 'settlement-fault';
    // Settlement faults are raised before the proposal is committed, and the
    // session keeps the pre-shot table and rules for this rollback.
    const recovery = await recoverFault(room, 'ACK_SETTLEMENT_FAULT', 'settlement_fault');
    recovered = recovery.ok;
    recoveryError = recovery.ok ? null : recovery.reason;
    physicsError = physicsError || 'settlement-fault';
    physicsOk = false;
  } else if (physicsOk === false && lifecycle === 'shot_in_flight') {
    failureKind = failureKind || 'unresolved-flight';
    recoveryError = 'unresolved-flight';
  }

  lifecycle = readLifecycle();
  if (
    !recovered
    && (
      (physicsOk === false && (lifecycle === 'shot_in_flight' || lifecycle === 'simulation_fault'))
      || lifecycle === 'settlement_fault'
      || lifecycle === 'simulation_fault'
      || (physicsOk === false && lifecycle === 'awaiting_settlement')
    )
  ) {
    // Rollback could not be established. End the match without naming a winner.
    terminated = terminateUnresolvedMatch(room, failureKind || 'physics-failed');
  }

  room.updatedAt = Date.now();
  const snapshot = leanSessionSnapshot(room.session);
  const table = leanTableBalls(room.session);
  lifecycle = readLifecycle();
  return {
    shotId: began?.shotId || null,
    snapshot,
    table,
    physicsError,
    physicsOk: lifecycle === 'settlement_fault' ? false : physicsOk,
    recovered,
    recoveryError,
    failureKind,
    terminated,
    lifecycle: lifecycle || null,
    stateVersion: snapshot?.stateVersion ?? null
  };
}

/**
 * Restore the pre-shot table and rules after an authoritative fault.
 * Runs as the server host. Player commands cannot request this recovery.
 */
async function recoverFault(room, commandType, expectedLifecycle) {
  const api = await loadSessionApi();
  const snap = room.session.getSnapshot();
  if (snap.lifecycle !== expectedLifecycle) {
    return { ok: false, reason: `not-in-${expectedLifecycle.replace('_', '-')}` };
  }
  const result = room.session.dispatch(
    api.createCommandEnvelope({
      commandId: `mp_fault_${room.roomId}_${commandType}_${snap.stateVersion}`,
      type: api.COMMAND_TYPES[commandType],
      expectedStateVersion: Number(snap.stateVersion) || 0,
      payload: {}
    }),
    { actorId: 'host', allowSystem: true, adapter: 'play-pool-mp' }
  );
  return {
    ok: Boolean(result.ok),
    reason: result.ok ? null : (result.reason || 'recovery-rejected')
  };
}

function terminateUnresolvedMatch(room, reason) {
  try {
    room.session?.dispose?.();
  } catch {
    /* isolate */
  }
  room.session = null;
  room._mpEventsBound = false;
  room.status = 'finished';
  room.faultTermination = {
    reason,
    winnerSeat: null,
    at: Date.now()
  };
  room.updatedAt = Date.now();
  return true;
}

/**
 * Race / best-of: host START_NEXT_GAME after a non-clinching rack.
 * Either seat may request; late peer gets idempotent ok if already racked.
 * The breaker is chosen only by GameSession from the configured break rule.
 * A client-supplied breakerSeat is ignored.
 */
export async function dispatchHostNextGame(room) {
  if (!room?.session) {
    return { ok: false, reason: 'match-not-started' };
  }

  const life = typeof room.session.getLifecycle === 'function'
    ? room.session.getLifecycle()
    : room.session.getSnapshot?.()?.lifecycle;
  const snapshotNow = () => ({
    snapshot: leanSessionSnapshot(room.session),
    table: leanTableBalls(room.session)
  });

  // Peer already advanced the match — treat as success so both clients unlock.
  if (
    life === 'rack_active'
    || life === 'intent_accepted'
    || life === 'awaiting_decision'
  ) {
    return { ok: true, already: true, ...snapshotNow() };
  }

  if (life !== 'game_complete') {
    return {
      ok: false,
      reason: life === 'match_complete' ? 'match-complete-use-rematch' : 'next-game-not-available',
      lifecycle: life || null,
      ...snapshotNow()
    };
  }

  const api = await loadSessionApi();
  const { createCommandEnvelope, COMMAND_TYPES } = api;
  const snap = room.session.getSnapshot();

  let envelope;
  try {
    envelope = createCommandEnvelope({
      commandId: `mp_next_${room.roomId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type: COMMAND_TYPES.START_NEXT_GAME,
      expectedStateVersion: Number(snap.stateVersion) || 0,
      payload: {}
    });
  } catch (err) {
    return {
      ok: false,
      reason: 'invalid-envelope',
      errors: [err?.message || String(err)],
      ...snapshotNow()
    };
  }

  const result = room.session.dispatch(envelope, {
    actorId: 'host',
    allowSystem: true,
    adapter: 'play-pool-mp'
  });
  room.updatedAt = Date.now();

  if (!result.ok) {
    const lifeAfter = typeof room.session.getLifecycle === 'function'
      ? room.session.getLifecycle()
      : room.session.getSnapshot?.()?.lifecycle;
    // Concurrent peer request already racked — idempotent success.
    if (
      lifeAfter === 'rack_active'
      || lifeAfter === 'intent_accepted'
      || lifeAfter === 'awaiting_decision'
    ) {
      return { ok: true, already: true, ...snapshotNow() };
    }
  }

  return {
    ok: Boolean(result.ok),
    reason: result.ok ? null : (result.reason || 'next-game-rejected'),
    errors: result.errors || null,
    dispatch: result,
    ...snapshotNow()
  };
}

export { PLAYER_COMMAND_ALLOW };
