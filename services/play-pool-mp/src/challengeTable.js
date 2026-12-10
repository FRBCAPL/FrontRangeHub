/**
 * Public "challenge table" rotation: winner stays, next in line plays,
 * loser may get back in line. Private rooms never touch this module.
 */
import crypto from 'node:crypto';
import { startRoomMatch } from './matchRuntime.js';

export const CALL_UP_MS = 30000;
export const REJOIN_OFFER_MS = 20000;
export const RESULT_PAUSE_MS = 4500;
export const SEAT_GRACE_MS = 60000;
export const LINE_GRACE_MS = 20000;
/** Table holder confirms the new challenger; auto-starts if they don't answer. */
export const START_CONFIRM_MS = 30000;
const MAX_LINE = 30;

function cleanName(name, fallback = 'Player') {
  return String(name || '').trim().slice(0, 40) || fallback;
}

/**
 * @param {object} args
 * @param {ReturnType<import('./roomStore.js').createRoomStore>} args.rooms
 * @param {object} args.hub  broadcast / sendToUser / setUserSpectator / userHasSocket / announceMatchStarted
 */
export function createChallengeTables({ rooms, hub }) {
  /** @type {Map<string, { call?: any, rotation?: any, seat: Map<string, any>, line: Map<string, any>, rejoin: Map<string, any> }>} */
  const timers = new Map();

  function timersFor(roomId) {
    if (!timers.has(roomId)) {
      timers.set(roomId, { seat: new Map(), line: new Map(), rejoin: new Map() });
    }
    return timers.get(roomId);
  }

  function clearAllTimers(roomId) {
    const t = timers.get(roomId);
    if (!t) return;
    clearTimeout(t.call);
    clearTimeout(t.rotation);
    clearTimeout(t.start);
    for (const map of [t.seat, t.line, t.rejoin]) {
      for (const id of map.values()) clearTimeout(id);
    }
    timers.delete(roomId);
  }

  function isPublic(room) {
    return room?.mode === 'public';
  }

  function broadcastState(room, extra = {}) {
    room.updatedAt = Date.now();
    hub.broadcast(room.roomId, { type: 'room.state', room: rooms.publicRoom(room), ...extra });
  }

  function seatOf(room, userId) {
    return room.seats.find((s) => s.userId && s.userId === String(userId)) || null;
  }

  function closeIfEmpty(room) {
    const seated = room.seats.some((s) => s.userId);
    if (seated || (room.queue || []).length > 0 || room.callUp) return false;
    hub.broadcast(room.roomId, { type: 'room.closed', reason: 'table-empty' });
    clearAllTimers(room.roomId);
    try { room.session?.dispose?.(); } catch { /* isolate */ }
    rooms.removeRoom(room.roomId);
    return true;
  }

  function vacateSeat(room, seat) {
    seat.userId = null;
    seat.displayName = null;
    seat.ready = false;
    seat.connected = false;
  }

  function clearPendingStart(room) {
    if (!room.pendingStart) return;
    room.pendingStart = null;
    clearTimeout(timers.get(room.roomId)?.start);
  }

  /** Both seats filled: the holder confirms before the rack (auto-start on timeout). */
  function requestStart(room) {
    if (room.session || room.pendingStart || !room.seats.every((s) => s.userId)) return;
    const holderSeat = Number(room.challengerSeat) === 1 ? 2 : 1;
    room.pendingStart = { holderSeat, deadline: Date.now() + START_CONFIRM_MS };
    const t = timersFor(room.roomId);
    clearTimeout(t.start);
    t.start = setTimeout(() => {
      const live = rooms.get(room.roomId);
      if (live?.pendingStart) void startIfReady(live);
    }, START_CONFIRM_MS);
    broadcastState(room);
  }

  function confirmStart(room, userId) {
    if (!isPublic(room)) return { ok: false, reason: 'not-a-public-table' };
    const seat = seatOf(room, userId);
    if (!room.pendingStart || !seat || seat.seat !== room.pendingStart.holderSeat) {
      return { ok: false, reason: 'not-your-start' };
    }
    void startIfReady(room);
    return { ok: true };
  }

  async function startIfReady(room) {
    clearPendingStart(room);
    if (room.session || !room.seats.every((s) => s.userId)) return;
    room.seats.forEach((s) => { s.ready = true; });
    // "Winner breaks" → the table holder (last winner) breaks; otherwise the challenger does.
    const challengerSeat = Number(room.challengerSeat) === 1 ? 1 : 2;
    const breakerSeat = room.matchFormat?.breakRule === 'winner'
      ? (challengerSeat === 1 ? 2 : 1)
      : challengerSeat;
    room.matchSeed = `mp_${room.roomId}_${Date.now()}`;
    const match = await startRoomMatch(room, { breakerSeat });
    if (!match.ok) {
      hub.broadcast(room.roomId, { type: 'error', reason: match.reason || 'match-start-failed' });
      return;
    }
    room.lastResult = null;
    room._rotationFor = null;
    hub.announceMatchStarted(room, breakerSeat, match);
  }

  /** Fill an open seat from the front of the line (one call-up at a time). */
  async function maybeFill(room) {
    if (!isPublic(room) || room.session || room.callUp) return;
    const open = room.seats.find((s) => !s.userId);
    if (!open) {
      requestStart(room);
      return;
    }
    clearPendingStart(room);
    while (room.queue.length > 0) {
      const next = room.queue.shift();
      if (!hub.userHasSocket(room.roomId, next.userId)) continue;
      room.callUp = {
        userId: next.userId,
        displayName: next.displayName,
        ticket: next.ticket,
        seat: open.seat,
        deadline: Date.now() + CALL_UP_MS
      };
      const t = timersFor(room.roomId);
      clearTimeout(t.call);
      t.call = setTimeout(() => onCallExpired(room.roomId, next.userId), CALL_UP_MS);
      hub.sendToUser(room.roomId, next.userId, {
        type: 'challenge.called',
        deadline: room.callUp.deadline,
        seat: open.seat
      });
      broadcastState(room);
      return;
    }
    broadcastState(room);
    closeIfEmpty(room);
  }

  function onCallExpired(roomId, userId) {
    const room = rooms.get(roomId);
    if (!room || room.callUp?.userId !== userId) return;
    room.callUp = null;
    hub.sendToUser(roomId, userId, { type: 'challenge.skipped', reason: 'call-up-timeout' });
    void maybeFill(room);
  }

  function joinLine(room, { userId, displayName }) {
    if (!isPublic(room)) return { ok: false, reason: 'not-a-public-table' };
    if (seatOf(room, userId)) return { ok: false, reason: 'already-seated' };
    if (room.callUp?.userId === userId) return { ok: false, reason: 'already-called' };
    const existing = room.queue.find((q) => q.userId === userId);
    if (existing) return { ok: true, ticket: existing.ticket, already: true };
    if (room.queue.length >= MAX_LINE) return { ok: false, reason: 'line-full' };
    const entry = {
      userId,
      displayName: cleanName(displayName),
      ticket: crypto.randomBytes(6).toString('hex'),
      joinedAt: Date.now()
    };
    room.queue.push(entry);
    const t = timersFor(room.roomId);
    clearTimeout(t.rejoin.get(userId));
    t.rejoin.delete(userId);
    if (room.rejoinOffers) delete room.rejoinOffers[userId];
    hub.sendToUser(room.roomId, userId, { type: 'challenge.ticket', ticket: entry.ticket });
    broadcastState(room);
    void maybeFill(room);
    return { ok: true, ticket: entry.ticket };
  }

  function leaveLine(room, userId) {
    if (!isPublic(room)) return { ok: false, reason: 'not-a-public-table' };
    const before = room.queue.length;
    room.queue = room.queue.filter((q) => q.userId !== userId);
    if (room.callUp?.userId === userId) {
      room.callUp = null;
      clearTimeout(timersFor(room.roomId).call);
      void maybeFill(room);
    }
    if (before !== room.queue.length) broadcastState(room);
    hub.sendToUser(room.roomId, userId, { type: 'challenge.ticket', ticket: null });
    closeIfEmpty(room);
    return { ok: true };
  }

  async function acceptCall(room, userId) {
    if (!isPublic(room) || room.callUp?.userId !== userId) {
      return { ok: false, reason: 'not-called' };
    }
    const seat = room.seats.find((s) => s.seat === room.callUp.seat && !s.userId)
      || room.seats.find((s) => !s.userId);
    if (!seat) return { ok: false, reason: 'no-open-seat' };
    clearTimeout(timersFor(room.roomId).call);
    seat.userId = userId;
    seat.displayName = room.callUp.displayName;
    seat.connected = true;
    seat.ready = true;
    room.callUp = null;
    if (!room.seats.every((s) => s.userId)) {
      // First seat of an empty table: this player holds the table.
      room.challengerSeat = seat.seat === 1 ? 2 : 1;
    } else {
      room.challengerSeat = seat.seat;
    }
    hub.setUserSpectator(room.roomId, userId, false);
    hub.sendToUser(room.roomId, userId, {
      type: 'room.joined',
      room: rooms.publicRoom(room),
      seat: seat.seat,
      spectator: false,
      snapshot: null,
      table: null
    });
    broadcastState(room);
    await maybeFill(room);
    return { ok: true, seat: seat.seat };
  }

  function rejoinLine(room, { userId, displayName }) {
    const offer = room.rejoinOffers?.[userId];
    if (!offer || offer.deadline < Date.now()) return { ok: false, reason: 'rejoin-expired' };
    return joinLine(room, { userId, displayName: displayName || offer.displayName });
  }

  /** Winner stays; loser's seat opens for the next in line. */
  function rotate(room, { winnerSeat, forfeitUserId = null }) {
    const t = timersFor(room.roomId);
    clearTimeout(t.rotation);
    const winner = room.seats.find((s) => s.seat === winnerSeat);
    const loser = room.seats.find((s) => s.seat !== winnerSeat);
    if (!winner || !loser) return;
    const loserUserId = loser.userId;
    const loserName = loser.displayName;

    if (winner.userId) {
      room.streak = room.streak?.userId === winner.userId
        ? { userId: winner.userId, count: room.streak.count + 1 }
        : { userId: winner.userId, count: 1 };
    }
    room.lastResult = {
      winnerName: winner.displayName || `Player ${winner.seat}`,
      loserName: loserName || `Player ${loser.seat}`,
      winnerSeat,
      streak: room.streak?.count || 1,
      forfeit: Boolean(forfeitUserId),
      at: Date.now()
    };

    try { room.session?.dispose?.(); } catch { /* isolate */ }
    room.session = null;
    room._mpEventsBound = false;
    room.rematchVotes = null;
    room.coinFlip = null;
    room.status = 'waiting';
    room.challengerSeat = loser.seat;
    vacateSeat(room, loser);
    winner.ready = true;

    if (loserUserId) {
      clearTimeout(t.seat.get(loserUserId));
      t.seat.delete(loserUserId);
      hub.setUserSpectator(room.roomId, loserUserId, true);
      hub.sendToUser(room.roomId, loserUserId, {
        type: 'room.joined',
        room: rooms.spectatorRoom(room),
        seat: null,
        spectator: true,
        rotation: true,
        snapshot: null,
        table: null
      });
      if (!forfeitUserId && hub.userHasSocket(room.roomId, loserUserId)) {
        const deadline = Date.now() + REJOIN_OFFER_MS;
        room.rejoinOffers = { ...(room.rejoinOffers || {}), [loserUserId]: { displayName: loserName, deadline } };
        clearTimeout(t.rejoin.get(loserUserId));
        t.rejoin.set(loserUserId, setTimeout(() => {
          if (room.rejoinOffers) delete room.rejoinOffers[loserUserId];
          t.rejoin.delete(loserUserId);
        }, REJOIN_OFFER_MS));
        hub.sendToUser(room.roomId, loserUserId, { type: 'challenge.rejoin_offer', deadline });
      }
    }

    broadcastState(room, { rotation: true, snapshot: null, table: null });
    void maybeFill(room);
  }

  /** Session event hook — schedule rotation once per finished match. */
  function onSessionProgress(room) {
    if (!isPublic(room) || !room.session) return;
    let snap = null;
    try { snap = room.session.getSnapshot(); } catch { return; }
    const match = snap?.match;
    if (!match?.complete) return;
    const winnerSeat = Number(match.winner ?? match.lastWinner);
    if (winnerSeat !== 1 && winnerSeat !== 2) return;
    const key = match.matchId || snap.sessionId;
    if (room._rotationFor === key) return;
    room._rotationFor = key;
    const t = timersFor(room.roomId);
    clearTimeout(t.rotation);
    t.rotation = setTimeout(() => {
      const live = rooms.get(room.roomId);
      if (live && live._rotationFor === key && live.session) rotate(live, { winnerSeat });
    }, RESULT_PAUSE_MS);
  }

  /** A seated player stepped away for good (button or grace expiry). */
  function releaseSeat(room, userId, { forfeit = true } = {}) {
    const seat = seatOf(room, userId);
    if (!seat) return;
    const other = room.seats.find((s) => s !== seat);
    clearPendingStart(room);
    if (room.session && other?.userId) {
      rotate(room, { winnerSeat: other.seat, forfeitUserId: forfeit ? userId : null });
      return;
    }
    try { room.session?.dispose?.(); } catch { /* isolate */ }
    room.session = null;
    room._mpEventsBound = false;
    room.status = 'waiting';
    if (room.streak?.userId === userId) room.streak = null;
    room.challengerSeat = seat.seat;
    vacateSeat(room, seat);
    hub.setUserSpectator(room.roomId, userId, true);
    if (closeIfEmpty(room)) return;
    broadcastState(room, { rotation: true, snapshot: null, table: null });
    void maybeFill(room);
  }

  function leaveSeat(room, userId) {
    if (!isPublic(room)) return { ok: false, reason: 'not-a-public-table' };
    if (!seatOf(room, userId)) return { ok: false, reason: 'not-a-seat' };
    releaseSeat(room, userId);
    return { ok: true };
  }

  /** Socket closed — grace before forfeit (seat) or losing your place (line). */
  function onSocketClosed(room, userId) {
    if (!isPublic(room) || hub.userHasSocket(room.roomId, userId)) return;
    const t = timersFor(room.roomId);
    if (seatOf(room, userId)) {
      clearTimeout(t.seat.get(userId));
      t.seat.set(userId, setTimeout(() => {
        t.seat.delete(userId);
        const live = rooms.get(room.roomId);
        if (live && !hub.userHasSocket(live.roomId, userId)) releaseSeat(live, userId);
      }, SEAT_GRACE_MS));
      return;
    }
    if (room.queue.some((q) => q.userId === userId) || room.callUp?.userId === userId) {
      clearTimeout(t.line.get(userId));
      t.line.set(userId, setTimeout(() => {
        t.line.delete(userId);
        const live = rooms.get(room.roomId);
        if (live && !hub.userHasSocket(live.roomId, userId)) leaveLine(live, userId);
      }, LINE_GRACE_MS));
    }
  }

  function onUserReturned(room, userId) {
    const t = timers.get(room?.roomId);
    if (!t) return;
    clearTimeout(t.seat.get(userId));
    t.seat.delete(userId);
    clearTimeout(t.line.get(userId));
    t.line.delete(userId);
  }

  /** Personal state for a (re)connecting user: their ticket / call-up / rejoin offer. */
  function personalState(room, userId) {
    if (!isPublic(room)) return null;
    const entry = room.queue.find((q) => q.userId === userId);
    const offer = room.rejoinOffers?.[userId];
    return {
      ticket: entry?.ticket || (room.callUp?.userId === userId ? room.callUp.ticket : null),
      called: room.callUp?.userId === userId ? { deadline: room.callUp.deadline, seat: room.callUp.seat } : null,
      rejoinDeadline: offer && offer.deadline > Date.now() ? offer.deadline : null
    };
  }

  return {
    joinLine,
    leaveLine,
    acceptCall,
    confirmStart,
    rejoinLine,
    leaveSeat,
    onSessionProgress,
    onSocketClosed,
    onUserReturned,
    personalState,
    clearAllTimers
  };
}
