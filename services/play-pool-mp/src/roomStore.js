/**
 * In-memory private rooms (Phase 8 Stage C).
 * No GameSession mutation yet beyond create — keep local Play Pool untouched.
 */
import crypto from 'node:crypto';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeRoomCode(length = 6) {
  let out = '';
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

function makeInviteToken() {
  return crypto.randomBytes(18).toString('base64url');
}

const DISCIPLINES = new Set([
  'eightball',
  'nineball',
  'tenball',
  'onepocket',
  'straightpool'
]);

/** Strip everything a viewer could use to act as a player. */
export function sanitizeForSpectator(room) {
  if (!room || typeof room !== 'object') return room;
  return {
    ...room,
    code: null,
    inviteToken: null,
    seats: Array.isArray(room.seats)
      ? room.seats.map((s) => ({ ...s, userId: s.userId ? 'seated' : null }))
      : room.seats
  };
}

export function createRoomStore({ maxRooms = 200 } = {}) {
  /** @type {Map<string, object>} */
  const byId = new Map();
  /** @type {Map<string, string>} */
  const codeToId = new Map();
  /** @type {Map<string, string>} */
  const tokenToId = new Map();

  /** Public-table line / streak view — display names + tickets only, never user ids. */
  function challengeSummary(room) {
    if (room.mode !== 'public') return null;
    const streakSeat = room.streak?.userId
      ? room.seats.find((s) => s.userId === room.streak.userId)?.seat ?? null
      : null;
    return {
      queue: (room.queue || []).map((q, i) => ({
        ticket: q.ticket,
        displayName: q.displayName,
        position: i + 1
      })),
      streak: streakSeat ? { seat: streakSeat, count: room.streak.count } : null,
      callUp: room.callUp
        ? { ticket: room.callUp.ticket, displayName: room.callUp.displayName, deadline: room.callUp.deadline }
        : null,
      pendingStart: room.pendingStart
        ? { holderSeat: room.pendingStart.holderSeat, deadline: room.pendingStart.deadline }
        : null,
      lastResult: room.lastResult || null
    };
  }

  function publicRoom(room) {
    return {
      roomId: room.roomId,
      code: room.code,
      inviteToken: room.inviteToken,
      mode: room.mode === 'public' ? 'public' : 'private',
      challenge: challengeSummary(room),
      allowSpectators: Boolean(room.allowSpectators),
      spectatorCount: Number(room.spectatorCount) || 0,
      discipline: room.discipline,
      matchFormat: room.matchFormat,
      status: room.status,
      seats: room.seats.map((s) => ({
        seat: s.seat,
        userId: s.userId,
        displayName: s.displayName,
        ready: s.ready,
        connected: s.connected,
        // Relative, so client clock skew does not distort the countdown.
        reconnectMsLeft: s.reconnectDeadline ? Math.max(0, s.reconnectDeadline - Date.now()) : null
      })),
      forfeit: room.forfeit || null,
      paused: Boolean(room.paused),
      createdAt: room.createdAt,
      updatedAt: room.updatedAt
    };
  }

  function get(roomId) {
    return byId.get(roomId) || null;
  }

  function findByCode(code) {
    const id = codeToId.get(String(code || '').trim().toUpperCase());
    return id ? get(id) : null;
  }

  function findByToken(token) {
    const id = tokenToId.get(String(token || '').trim());
    return id ? get(id) : null;
  }

  function sessionLifecycle(room) {
    try {
      if (typeof room.session?.getLifecycle === 'function') return room.session.getLifecycle();
      return room.session?.getSnapshot?.()?.lifecycle || null;
    } catch {
      return null;
    }
  }

  /**
   * Public "Watch live game" list: spectator-enabled tables that are in progress
   * with at least one player still connected. No codes / tokens / user ids.
   */
  function listWatchable() {
    const out = [];
    for (const room of byId.values()) {
      if (!room.allowSpectators) continue;
      const isPublic = room.mode === 'public';
      if (!room.seats.some((s) => s.connected)) continue;
      if (isPublic) {
        // Challenge tables stay listed between games (winner waiting for the next in line).
        if (!room.seats.some((s) => s.userId)) continue;
      } else {
        if (room.status !== 'coin_flip' && room.status !== 'playing') continue;
        if (!room.seats.every((s) => s.userId)) continue;
        if (sessionLifecycle(room) === 'match_complete') continue;
      }
      const streakCount = room.streak?.userId
        && room.seats.some((s) => s.userId === room.streak.userId)
        ? room.streak.count
        : 0;
      out.push({
        roomId: room.roomId,
        mode: isPublic ? 'public' : 'private',
        discipline: room.discipline,
        matchFormat: room.matchFormat,
        status: room.status,
        players: room.seats.map((s) => (s.userId ? (s.displayName || `Player ${s.seat}`) : null)),
        streak: streakCount,
        queueLength: isPublic ? (room.queue || []).length : 0,
        spectatorCount: Number(room.spectatorCount) || 0,
        updatedAt: room.updatedAt
      });
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  /** Room view for spectators: no join code, invite token, or seat user ids. */
  function spectatorRoom(room) {
    return sanitizeForSpectator(publicRoom(room));
  }

  function setSpectatorCount(roomId, count) {
    const room = get(roomId);
    if (!room) return;
    room.spectatorCount = Math.max(0, Number(count) || 0);
  }

  function createRoom({
    discipline = 'nineball',
    matchFormat = { type: 'single' },
    hostUserId,
    hostDisplayName = 'Player 1',
    allowSpectators = false,
    mode = 'private'
  } = {}) {
    const isPublic = mode === 'public';
    if (!DISCIPLINES.has(discipline)) {
      return { ok: false, reason: 'invalid-discipline' };
    }
    if (!hostUserId) {
      return { ok: false, reason: 'host-required' };
    }
    if (byId.size >= maxRooms) {
      return { ok: false, reason: 'room-capacity' };
    }

    let code = makeRoomCode();
    while (codeToId.has(code)) code = makeRoomCode();
    const inviteToken = makeInviteToken();
    const roomId = `room_${crypto.randomBytes(10).toString('hex')}`;
    const now = Date.now();
    const room = {
      roomId,
      code,
      inviteToken,
      mode: isPublic ? 'public' : 'private',
      // Public challenge tables are always watchable — the line watches while waiting.
      allowSpectators: isPublic || Boolean(allowSpectators),
      spectatorCount: 0,
      queue: [],
      streak: null,
      callUp: null,
      lastResult: null,
      discipline,
      matchFormat: matchFormat && typeof matchFormat === 'object'
        ? { ...matchFormat }
        : { type: 'single' },
      status: 'waiting',
      seats: [
        {
          seat: 1,
          userId: String(hostUserId),
          displayName: String(hostDisplayName || 'Player 1').slice(0, 40),
          ready: false,
          connected: true
        },
        {
          seat: 2,
          userId: null,
          displayName: null,
          ready: false,
          connected: false
        }
      ],
      session: null,
      createdAt: now,
      updatedAt: now
    };
    byId.set(roomId, room);
    codeToId.set(code, roomId);
    tokenToId.set(inviteToken, roomId);
    return { ok: true, room: publicRoom(room) };
  }

  function joinRoom({
    code = null,
    inviteToken = null,
    userId,
    displayName = 'Player 2'
  } = {}) {
    if (!userId) return { ok: false, reason: 'user-required' };
    const room = inviteToken
      ? findByToken(inviteToken)
      : findByCode(code);
    if (!room) return { ok: false, reason: 'room-not-found' };
    if (room.mode === 'public') return { ok: false, reason: 'public-table-use-line' };

    // Seated players may come back at any stage (refresh / dropped connection).
    const existing = room.seats.find((s) => s.userId === String(userId));
    if (!existing && room.status === 'finished') {
      return { ok: false, reason: 'match-ended', status: room.status };
    }
    if (!existing && room.status !== 'waiting') {
      return { ok: false, reason: 'room-not-joinable', status: room.status };
    }
    if (existing) {
      existing.connected = true;
      existing.displayName = String(displayName || existing.displayName || 'Player').slice(0, 40);
      room.updatedAt = Date.now();
      return { ok: true, room: publicRoom(room), seat: existing.seat, rejoined: true };
    }

    const open = room.seats.find((s) => !s.userId);
    if (!open) return { ok: false, reason: 'room-full' };

    open.userId = String(userId);
    open.displayName = String(displayName || 'Player 2').slice(0, 40);
    open.connected = true;
    open.ready = false;
    room.updatedAt = Date.now();
    return { ok: true, room: publicRoom(room), seat: open.seat, rejoined: false };
  }

  function setReady({ roomId, userId, ready = true } = {}) {
    const room = get(roomId);
    if (!room) return { ok: false, reason: 'room-not-found' };
    const seat = room.seats.find((s) => s.userId === String(userId));
    if (!seat) return { ok: false, reason: 'not-a-seat' };
    seat.ready = Boolean(ready);
    room.updatedAt = Date.now();
    const bothReady = room.seats.every((s) => s.userId && s.ready);
    return { ok: true, room: publicRoom(room), bothReady };
  }

  function listPublic() {
    return [...byId.values()].map(publicRoom);
  }

  function removeRoom(roomId) {
    const room = get(roomId);
    if (!room) return { ok: false, reason: 'room-not-found' };
    byId.delete(roomId);
    codeToId.delete(room.code);
    tokenToId.delete(room.inviteToken);
    return { ok: true };
  }

  /** Recreate a paused private room from a saved copy, keeping its original room id. */
  function restorePrivateRoom(saved) {
    if (!saved?.roomId || byId.has(saved.roomId)) {
      return { ok: false, reason: byId.has(saved?.roomId) ? 'room-exists' : 'invalid-saved-match' };
    }
    if (byId.size >= maxRooms) return { ok: false, reason: 'room-capacity' };
    if (!DISCIPLINES.has(saved.discipline)) return { ok: false, reason: 'invalid-discipline' };
    let code = String(saved.code || '').toUpperCase();
    if (!code || codeToId.has(code)) {
      do {
        code = makeRoomCode();
      } while (codeToId.has(code));
    }
    let inviteToken = String(saved.inviteToken || '');
    if (!inviteToken || tokenToId.has(inviteToken)) inviteToken = makeInviteToken();
    const now = Date.now();
    const room = {
      roomId: saved.roomId,
      code,
      inviteToken,
      mode: 'private',
      allowSpectators: Boolean(saved.allowSpectators),
      spectatorCount: 0,
      queue: [],
      streak: null,
      callUp: null,
      lastResult: null,
      discipline: saved.discipline,
      matchFormat: saved.matchFormat && typeof saved.matchFormat === 'object'
        ? { ...saved.matchFormat }
        : { type: 'single' },
      status: 'playing',
      seats: [1, 2].map((seat) => {
        const source = (saved.seats || []).find((s) => Number(s.seat) === seat) || {};
        return {
          seat,
          userId: source.userId ? String(source.userId) : null,
          displayName: source.displayName || `Player ${seat}`,
          ready: true,
          connected: false
        };
      }),
      session: null,
      matchSeed: saved.checkpoint?.authority?.matchSeed || null,
      paused: true,
      createdAt: now,
      updatedAt: now
    };
    byId.set(room.roomId, room);
    codeToId.set(code, room.roomId);
    tokenToId.set(inviteToken, room.roomId);
    return { ok: true, room };
  }

  return {
    createRoom,
    joinRoom,
    setReady,
    restorePrivateRoom,
    get,
    findByCode,
    findByToken,
    listWatchable,
    publicRoom,
    spectatorRoom,
    setSpectatorCount,
    listPublic,
    /** Internal room objects for server-side maintenance such as expiration. */
    listRooms: () => [...byId.values()],
    removeRoom,
    size: () => byId.size
  };
}
