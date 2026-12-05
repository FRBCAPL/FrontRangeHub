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
export function runBeginShotPhysics(room, began = null) {
  let physicsError = null;
  let physicsResult = null;
  try {
    if (typeof room?.session?.runPhysicsUntilRest === 'function') {
      physicsResult = room.session.runPhysicsUntilRest();
    }
  } catch (err) {
    physicsError = err?.message || String(err);
  }
  room.updatedAt = Date.now();
  const snapshot = leanSessionSnapshot(room.session);
  const table = leanTableBalls(room.session);
  return {
    shotId: began?.shotId || null,
    snapshot,
    table,
    physicsError,
    physicsOk: physicsResult ? Boolean(physicsResult.ok) : null
  };
}

/**
 * Race / best-of: host START_NEXT_GAME after a non-clinching rack.
 * Either seat may request; late peer gets idempotent ok if already racked.
 */
export async function dispatchHostNextGame(room, { breakerSeat = null } = {}) {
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
  const payload = {};
  if (breakerSeat != null) {
    payload.breakerSeat = Number(breakerSeat) === 2 ? 2 : 1;
  }

  let envelope;
  try {
    envelope = createCommandEnvelope({
      commandId: `mp_next_${room.roomId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type: COMMAND_TYPES.START_NEXT_GAME,
      expectedStateVersion: Number(snap.stateVersion) || 0,
      payload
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
