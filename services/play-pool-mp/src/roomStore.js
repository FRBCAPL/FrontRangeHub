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

export function createRoomStore({ maxRooms = 200 } = {}) {
  /** @type {Map<string, object>} */
  const byId = new Map();
  /** @type {Map<string, string>} */
  const codeToId = new Map();
  /** @type {Map<string, string>} */
  const tokenToId = new Map();

  function publicRoom(room) {
    return {
      roomId: room.roomId,
      code: room.code,
      inviteToken: room.inviteToken,
      discipline: room.discipline,
      matchFormat: room.matchFormat,
      status: room.status,
      seats: room.seats.map((s) => ({
        seat: s.seat,
        userId: s.userId,
        displayName: s.displayName,
        ready: s.ready,
        connected: s.connected
      })),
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

  function createRoom({
    discipline = 'nineball',
    matchFormat = { type: 'single' },
    hostUserId,
    hostDisplayName = 'Player 1'
  } = {}) {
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
    if (room.status !== 'waiting') {
      return { ok: false, reason: 'room-not-joinable', status: room.status };
    }

    const existing = room.seats.find((s) => s.userId === String(userId));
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

  return {
    createRoom,
    joinRoom,
    setReady,
    get,
    findByCode,
    findByToken,
    publicRoom,
    listPublic,
    removeRoom,
    size: () => byId.size
  };
}
