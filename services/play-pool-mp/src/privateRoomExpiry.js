/**
 * Expiration and cleanup for private rooms held in memory.
 *
 * - Waiting or coin-flip rooms with no connected player expire after inactivity.
 * - Live matches stay while a seated player is connected.
 * - A live match with every seated player disconnected stays through the reconnect
 *   grace period, then through an additional abandonment window.
 * - Finished matches stay for a rematch window.
 * Public challenge tables keep their own lifecycle and are not expired here.
 */
import { RECONNECT_GRACE_MS, isPrivateMatchLive } from './privateMatchPresence.js';

export const WAITING_ROOM_TTL_MS = 10 * 60 * 1000;
export const ABANDONED_MATCH_TTL_MS = 5 * 60 * 1000;
export const FINISHED_ROOM_TTL_MS = 30 * 60 * 1000;
export const EXPIRY_SWEEP_MS = 30 * 1000;

function positiveMs(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function readPrivateRoomExpiryConfig(env = process.env, reconnectGraceMs = RECONNECT_GRACE_MS) {
  return {
    waitingTtlMs: positiveMs(env.PLAY_POOL_MP_WAITING_ROOM_TTL_MS, WAITING_ROOM_TTL_MS),
    abandonedTtlMs: positiveMs(env.PLAY_POOL_MP_ABANDONED_MATCH_TTL_MS, ABANDONED_MATCH_TTL_MS),
    finishedTtlMs: positiveMs(env.PLAY_POOL_MP_FINISHED_ROOM_TTL_MS, FINISHED_ROOM_TTL_MS),
    reconnectGraceMs: positiveMs(reconnectGraceMs, RECONNECT_GRACE_MS),
    sweepMs: positiveMs(env.PLAY_POOL_MP_ROOM_SWEEP_MS, EXPIRY_SWEEP_MS)
  };
}

function lifecycleOf(room) {
  try {
    if (typeof room.session?.getLifecycle === 'function') return room.session.getLifecycle();
    return room.session?.getSnapshot?.()?.lifecycle || null;
  } catch {
    return null;
  }
}

function isFinished(room) {
  if (room.status === 'finished') return true;
  if (room.forfeit) return true;
  const life = lifecycleOf(room);
  if (life === 'match_complete') return true;
  if (room.session?.getSnapshot?.()?.match?.complete) return true;
  const type = room.matchFormat?.type || 'single';
  return type === 'single' && life === 'game_complete';
}

/**
 * @returns {string|null} expiration reason, or null when the room must be kept
 */
export function privateRoomExpiryReason(room, {
  now = Date.now(),
  seatedConnected = false,
  config = readPrivateRoomExpiryConfig()
} = {}) {
  if (!room || room.mode === 'public') return null;
  // Saved and paused by agreement: the players' signed copies allow a later resume,
  // and the room in memory stays until they return.
  if (room.paused && isPrivateMatchLive(room)) return null;
  const idleMs = now - Number(room.updatedAt || room.createdAt || now);

  if (isFinished(room)) {
    return idleMs >= config.finishedTtlMs ? 'finished-rematch-window-ended' : null;
  }

  if (seatedConnected) return null;

  if (room.status === 'waiting' || room.status === 'coin_flip' || !room.session) {
    if (isPrivateMatchLive(room)) {
      // handled below
    } else {
      return idleMs >= config.waitingTtlMs ? 'waiting-room-inactive' : null;
    }
  }

  if (isPrivateMatchLive(room)) {
    const deadlines = (room.seats || [])
      .map((s) => Number(s.reconnectDeadline) || 0)
      .filter((d) => d > 0);
    if (deadlines.some((d) => d > now)) return null;
    const graceEnd = deadlines.length ? Math.max(...deadlines) : null;
    const abandonedSince = graceEnd != null
      ? now - graceEnd
      : idleMs - config.reconnectGraceMs;
    return abandonedSince >= config.abandonedTtlMs ? 'match-abandoned' : null;
  }

  return idleMs >= config.finishedTtlMs ? 'finished-rematch-window-ended' : null;
}

export function createPrivateRoomExpiry({
  rooms,
  hub,
  config = readPrivateRoomExpiryConfig(),
  now = () => Date.now()
}) {
  function sweep() {
    const removed = [];
    const at = now();
    for (const room of rooms.listRooms()) {
      if (room.mode === 'public') continue;
      const seatedConnected = (room.seats || []).some(
        (s) => s.userId && hub.userHasSocket(room.roomId, s.userId)
      );
      const reason = privateRoomExpiryReason(room, { now: at, seatedConnected, config });
      if (!reason) continue;
      hub.releaseRoom(room.roomId, reason);
      removed.push({ roomId: room.roomId, reason });
    }
    return removed;
  }

  let timer = null;
  function start() {
    if (timer) return;
    timer = setInterval(sweep, config.sweepMs);
    timer.unref?.();
  }
  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  return { sweep, start, stop, config };
}
