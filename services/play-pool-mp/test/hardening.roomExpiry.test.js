/**
 * Play Pool — Correctness and Multiplayer Hardening.
 * H4: private-room expiration and cleanup.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRoomStore } from '../src/roomStore.js';
import { createRoomHub } from '../src/roomHub.js';
import {
  createPrivateRoomExpiry,
  privateRoomExpiryReason,
  ABANDONED_MATCH_TTL_MS,
  FINISHED_ROOM_TTL_MS,
  WAITING_ROOM_TTL_MS
} from '../src/privateRoomExpiry.js';
import { RECONNECT_GRACE_MS } from '../src/privateMatchPresence.js';

function fakeSocket() {
  const sent = [];
  return {
    readyState: 1,
    sent,
    send(raw) {
      sent.push(JSON.parse(String(raw)));
    },
    close() {
      this.readyState = 3;
    }
  };
}

function privateRoom(rooms, { host = 'alice', guest = 'bob', mode = 'private' } = {}) {
  const created = rooms.createRoom({ discipline: 'nineball', hostUserId: host, mode });
  if (guest) rooms.joinRoom({ code: created.room.code, userId: guest });
  return rooms.get(created.room.roomId);
}

const config = {
  waitingTtlMs: WAITING_ROOM_TTL_MS,
  abandonedTtlMs: ABANDONED_MATCH_TTL_MS,
  finishedTtlMs: FINISHED_ROOM_TTL_MS,
  reconnectGraceMs: RECONNECT_GRACE_MS,
  sweepMs: 1000
};

describe('H4 private-room expiration', () => {
  it('expires an inactive waiting room with no connected player and releases its indexes', async () => {
    const rooms = createRoomStore();
    const hub = createRoomHub(rooms);
    const room = privateRoom(rooms, { guest: null });
    const code = room.code;
    const token = room.inviteToken;
    let now = room.updatedAt + WAITING_ROOM_TTL_MS - 1;
    const expiry = createPrivateRoomExpiry({ rooms, hub, config, now: () => now });
    assert.deepEqual(expiry.sweep(), []);
    assert.equal(rooms.size(), 1);

    now = room.updatedAt + WAITING_ROOM_TTL_MS + 1;
    const removed = expiry.sweep();
    assert.equal(removed.length, 1);
    assert.equal(removed[0].reason, 'waiting-room-inactive');
    assert.equal(rooms.size(), 0);
    assert.equal(rooms.findByCode(code), null);
    assert.equal(rooms.findByToken(token), null);
    assert.equal(hub.channelCount(), 0);
  });

  it('keeps a waiting room while its host is connected', async () => {
    const rooms = createRoomStore();
    const hub = createRoomHub(rooms);
    const room = privateRoom(rooms, { guest: null });
    const socket = fakeSocket();
    hub.registerSocket(socket, { userId: 'alice', mode: 'dev' });
    await hub.handleMessage(socket, { type: 'room.subscribe', roomId: room.roomId });
    const expiry = createPrivateRoomExpiry({
      rooms,
      hub,
      config,
      now: () => room.updatedAt + WAITING_ROOM_TTL_MS * 5
    });
    assert.deepEqual(expiry.sweep(), []);
    assert.equal(rooms.get(room.roomId), room);
  });

  it('keeps an active match while a player is connected and during reconnect grace', () => {
    const rooms = createRoomStore();
    const hub = createRoomHub(rooms);
    const room = privateRoom(rooms);
    room.status = 'playing';
    room.session = {
      getLifecycle: () => 'rack_active',
      getSnapshot: () => ({ lifecycle: 'rack_active', match: { complete: false } })
    };
    const now = room.updatedAt + 60 * 60 * 1000;
    assert.equal(privateRoomExpiryReason(room, { now, seatedConnected: true, config }), null);

    room.seats[0].reconnectDeadline = now + 10_000;
    room.seats[1].reconnectDeadline = now + 20_000;
    assert.equal(privateRoomExpiryReason(room, { now, seatedConnected: false, config }), null);
  });

  it('removes an abandoned live match after reconnect grace and the abandonment window', () => {
    const rooms = createRoomStore();
    const hub = createRoomHub(rooms);
    const room = privateRoom(rooms);
    room.status = 'playing';
    let disposed = false;
    room.session = {
      getLifecycle: () => 'rack_active',
      getSnapshot: () => ({ lifecycle: 'rack_active', match: { complete: false } }),
      dispose: () => { disposed = true; }
    };
    const graceEnd = room.updatedAt + RECONNECT_GRACE_MS;
    room.seats.forEach((s) => {
      s.connected = false;
      s.reconnectDeadline = graceEnd;
    });
    const expiry = createPrivateRoomExpiry({
      rooms,
      hub,
      config,
      now: () => graceEnd + ABANDONED_MATCH_TTL_MS - 1
    });
    assert.deepEqual(expiry.sweep(), []);

    const later = createPrivateRoomExpiry({
      rooms,
      hub,
      config,
      now: () => graceEnd + ABANDONED_MATCH_TTL_MS + 1
    });
    const removed = later.sweep();
    assert.equal(removed[0]?.reason, 'match-abandoned');
    assert.equal(rooms.get(room.roomId), null);
    assert.equal(disposed, true);
  });

  it('keeps a finished private match through the rematch window, then removes it', async () => {
    const rooms = createRoomStore();
    const hub = createRoomHub(rooms);
    const room = privateRoom(rooms);
    room.status = 'finished';
    room.forfeit = { winnerSeat: 1, loserSeat: 2 };
    const socket = fakeSocket();
    hub.registerSocket(socket, { userId: 'alice', mode: 'dev' });
    await hub.handleMessage(socket, { type: 'room.subscribe', roomId: room.roomId });

    let now = room.updatedAt + FINISHED_ROOM_TTL_MS - 1;
    const expiry = createPrivateRoomExpiry({ rooms, hub, config, now: () => now });
    assert.deepEqual(expiry.sweep(), []);
    assert.ok(rooms.get(room.roomId));

    now = room.updatedAt + FINISHED_ROOM_TTL_MS + 1;
    assert.equal(expiry.sweep()[0]?.reason, 'finished-rematch-window-ended');
    assert.equal(rooms.get(room.roomId), null);
    assert.equal(hub.channelCount(), 0);
    assert.ok(socket.sent.some((m) => m.type === 'room.closed'));
  });

  it('does not expire public challenge tables', () => {
    const rooms = createRoomStore();
    const hub = createRoomHub(rooms);
    const room = privateRoom(rooms, { mode: 'public', guest: null });
    const expiry = createPrivateRoomExpiry({
      rooms,
      hub,
      config,
      now: () => room.updatedAt + FINISHED_ROOM_TTL_MS * 10
    });
    assert.deepEqual(expiry.sweep(), []);
    assert.ok(rooms.get(room.roomId));
  });

  it('frees capacity after expired rooms are removed', () => {
    const rooms = createRoomStore({ maxRooms: 1 });
    const hub = createRoomHub(rooms);
    const room = privateRoom(rooms, { guest: null });
    assert.equal(rooms.createRoom({ hostUserId: 'other' }).reason, 'room-capacity');
    const expiry = createPrivateRoomExpiry({
      rooms,
      hub,
      config,
      now: () => room.updatedAt + WAITING_ROOM_TTL_MS + 1
    });
    expiry.sweep();
    assert.equal(rooms.createRoom({ hostUserId: 'other' }).ok, true);
  });
});
