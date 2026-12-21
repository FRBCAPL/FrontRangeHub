/**
 * Private matches: reconnect window after a dropped socket, and forfeits.
 * - Deliberate leave (match.leave) during a live match → immediate forfeit.
 * - Socket lost → seat held for RECONNECT_GRACE_MS, then forfeit.
 * Public challenge tables keep their own rules in challengeTable.js.
 */

export const RECONNECT_GRACE_MS = 120000;

/** Live = started, and the series is not already decided (mirrors isResumableActiveCheckpoint). */
export function isPrivateMatchLive(room) {
  if (!room || room.mode === 'public' || room.status !== 'playing' || !room.session) return false;
  let snap = null;
  try {
    snap = room.session.getSnapshot?.() || null;
  } catch {
    snap = null;
  }
  if (!snap) return true;
  if (snap.match?.complete) return false;
  const life = snap.lifecycle;
  if (life === 'match_complete') return false;
  const type = snap.matchFormat?.type || room.matchFormat?.type || 'single';
  if (type === 'single' && life === 'game_complete') return false;
  return true;
}

export function createPrivateMatchPresence({ rooms, hub, graceMs = RECONNECT_GRACE_MS }) {
  /** roomId → Map<userId, timeout> */
  const timers = new Map();

  function timersFor(roomId) {
    if (!timers.has(roomId)) timers.set(roomId, new Map());
    return timers.get(roomId);
  }

  function clearTimer(roomId, userId) {
    const t = timers.get(roomId);
    if (!t) return;
    clearTimeout(t.get(userId));
    t.delete(userId);
    if (t.size === 0) timers.delete(roomId);
  }

  function clearRoomTimers(roomId) {
    const t = timers.get(roomId);
    if (!t) return;
    for (const id of t.values()) clearTimeout(id);
    timers.delete(roomId);
  }

  function broadcastState(room) {
    hub.broadcast(room.roomId, { type: 'room.state', room: rooms.publicRoom(room) });
  }

  function forfeit(room, loserUserId, reason) {
    const loser = room?.seats?.find((s) => s.userId === String(loserUserId));
    const winner = room?.seats?.find((s) => s !== loser && s.userId);
    if (!loser || !winner) return { ok: false, reason: 'no-opponent' };
    let wins = null;
    try {
      wins = room.session?.getSnapshot?.()?.match?.wins || null;
    } catch {
      wins = null;
    }
    clearRoomTimers(room.roomId);
    room.forfeit = {
      winnerSeat: winner.seat,
      loserSeat: loser.seat,
      winnerName: winner.displayName || `Player ${winner.seat}`,
      loserName: loser.displayName || `Player ${loser.seat}`,
      reason: reason === 'timeout' ? 'timeout' : 'left',
      wins,
      at: Date.now()
    };
    try { room.session?.dispose?.(); } catch { /* isolate */ }
    room.session = null;
    room._mpEventsBound = false;
    room.rematchVotes = null;
    room.status = 'finished';
    room.seats.forEach((s) => { s.reconnectDeadline = null; });
    room.updatedAt = Date.now();
    hub.broadcast(room.roomId, {
      type: 'match.forfeit',
      forfeit: room.forfeit,
      room: rooms.publicRoom(room)
    });
    return { ok: true, forfeit: room.forfeit };
  }

  /** Explicit "Leave online" while the match is live. */
  function leave(room, userId) {
    if (!isPrivateMatchLive(room)) return { ok: false, reason: 'not-in-match' };
    // Both players agreed to save and pause: leaving is not a forfeit.
    if (room.paused) return { ok: true, paused: true };
    return forfeit(room, userId, 'left');
  }

  function onSeatSocketClosed(room, userId) {
    if (!isPrivateMatchLive(room) || hub.userHasSocket(room.roomId, userId)) return;
    if (room.paused) return;
    const seat = room.seats.find((s) => s.userId === String(userId));
    if (!seat) return;
    clearTimer(room.roomId, userId);
    seat.reconnectDeadline = Date.now() + graceMs;
    timersFor(room.roomId).set(userId, setTimeout(() => {
      clearTimer(room.roomId, userId);
      const live = rooms.get(room.roomId);
      if (!live || !isPrivateMatchLive(live) || hub.userHasSocket(live.roomId, userId)) return;
      if (live.paused) return;
      const other = live.seats.find((s) => s.userId && s.userId !== String(userId));
      // Both players gone: nobody to award the win to — just drop the countdown.
      if (!other || !hub.userHasSocket(live.roomId, other.userId)) {
        const mine = live.seats.find((s) => s.userId === String(userId));
        if (mine) mine.reconnectDeadline = null;
        broadcastState(live);
        return;
      }
      forfeit(live, userId, 'timeout');
    }, graceMs));
    room.updatedAt = Date.now();
    broadcastState(room);
  }

  /** Call before sending room.joined so the returning seat's countdown is already gone. */
  function onSeatReturned(room, userId) {
    clearTimer(room.roomId, userId);
    const seat = room?.seats?.find((s) => s.userId === String(userId));
    if (seat) seat.reconnectDeadline = null;
  }

  return { leave, forfeit, onSeatSocketClosed, onSeatReturned, clearRoomTimers };
}
