/**
 * Play Pool — Correctness and Multiplayer Hardening, second pass.
 * H4: cleanup, expiration boundaries, and operations against removed rooms.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRoomStore } from '../src/roomStore.js';
import { createRoomHub } from '../src/roomHub.js';
import { startRoomMatch } from '../src/matchRuntime.js';
import {
  createPrivateRoomExpiry,
  FINISHED_ROOM_TTL_MS,
  WAITING_ROOM_TTL_MS,
  ABANDONED_MATCH_TTL_MS
} from '../src/privateRoomExpiry.js';
import { RECONNECT_GRACE_MS } from '../src/privateMatchPresence.js';

function fakeSocket() {
  const sent = [];
  return {
    readyState: 1,
    sent,
    send(raw) { sent.push(JSON.parse(String(raw))); },
    close() { this.readyState = 3; }
  };
}

const config = {
  waitingTtlMs: WAITING_ROOM_TTL_MS,
  abandonedTtlMs: ABANDONED_MATCH_TTL_MS,
  finishedTtlMs: FINISHED_ROOM_TTL_MS,
  reconnectGraceMs: RECONNECT_GRACE_MS,
  sweepMs: 1000
};

describe('H4 room lifecycle boundaries', () => {
  it('unsubscribes session listeners and disposes the session when a room is released', async () => {
    const rooms = createRoomStore();
    const created = rooms.createRoom({ discipline: 'nineball', hostUserId: 'alice' });
    rooms.joinRoom({ code: created.room.code, userId: 'bob' });
    rooms.setReady({ roomId: created.room.roomId, userId: 'alice', ready: true });
    rooms.setReady({ roomId: created.room.roomId, userId: 'bob', ready: true });
    const room = rooms.get(created.room.roomId);
    assert.equal((await startRoomMatch(room)).ok, true);
    const hub = createRoomHub(rooms);
    const socket = fakeSocket();
    hub.registerSocket(socket, { userId: 'alice', mode: 'dev' });
    await hub.handleMessage(socket, { type: 'room.subscribe', roomId: room.roomId });

    const session = room.session;
    let unsubscribed = false;
    const original = session.subscribe.bind(session);
    void original;
    const unsubscribe = room._mpUnsubscribe;
    assert.equal(typeof unsubscribe, 'function');
    room._mpUnsubscribe = () => {
      unsubscribed = true;
      unsubscribe();
    };
    let disposed = false;
    const dispose = session.dispose.bind(session);
    session.dispose = () => {
      disposed = true;
      dispose();
    };

    hub.releaseRoom(room.roomId, 'finished-rematch-window-ended');
    assert.equal(unsubscribed, true);
    assert.equal(disposed, true);
    assert.equal(rooms.get(room.roomId), null);
    assert.equal(hub.channelCount(), 0);
    assert.ok(socket.sent.some((m) => m.type === 'room.closed' && m.reason === 'finished-rematch-window-ended'));
  });

  it('keeps a room when a seated player reconnects before the expiration sweep', async () => {
    const rooms = createRoomStore();
    const hub = createRoomHub(rooms);
    const created = rooms.createRoom({ discipline: 'nineball', hostUserId: 'alice' });
    const room = rooms.get(created.room.roomId);
    const socket = fakeSocket();
    hub.registerSocket(socket, { userId: 'alice', mode: 'dev' });
    await hub.handleMessage(socket, { type: 'room.subscribe', roomId: room.roomId });
    const expiry = createPrivateRoomExpiry({
      rooms,
      hub,
      config,
      now: () => room.updatedAt + WAITING_ROOM_TTL_MS + 1
    });
    assert.deepEqual(expiry.sweep(), []);
    assert.equal(rooms.get(room.roomId), room);
  });

  it('rejects reconnects and rematch votes against a removed room', async () => {
    const rooms = createRoomStore();
    const hub = createRoomHub(rooms);
    const created = rooms.createRoom({ discipline: 'nineball', hostUserId: 'alice' });
    rooms.joinRoom({ code: created.room.code, userId: 'bob' });
    const room = rooms.get(created.room.roomId);
    const socket = fakeSocket();
    hub.registerSocket(socket, { userId: 'alice', mode: 'dev' });
    await hub.handleMessage(socket, { type: 'room.subscribe', roomId: room.roomId });
    hub.releaseRoom(room.roomId, 'finished-rematch-window-ended');

    socket.sent.length = 0;
    await hub.handleMessage(socket, { type: 'room.subscribe', roomId: room.roomId });
    assert.equal(socket.sent.at(-1).reason, 'room-not-found');

    await hub.handleMessage(socket, { type: 'rematch.vote', yes: true });
    assert.ok(socket.sent.some((m) => m.type === 'error'));
    assert.equal(rooms.get(room.roomId), null);
  });

  it('tells connected players when a finished room reaches the end of its rematch window', async () => {
    const rooms = createRoomStore();
    const hub = createRoomHub(rooms);
    const created = rooms.createRoom({ discipline: 'nineball', hostUserId: 'alice' });
    rooms.joinRoom({ code: created.room.code, userId: 'bob' });
    const room = rooms.get(created.room.roomId);
    room.status = 'finished';
    const alice = fakeSocket();
    const bob = fakeSocket();
    hub.registerSocket(alice, { userId: 'alice', mode: 'dev' });
    hub.registerSocket(bob, { userId: 'bob', mode: 'dev' });
    await hub.handleMessage(alice, { type: 'room.subscribe', roomId: room.roomId });
    await hub.handleMessage(bob, { type: 'room.subscribe', roomId: room.roomId });
    const expiry = createPrivateRoomExpiry({
      rooms,
      hub,
      config,
      now: () => room.updatedAt + FINISHED_ROOM_TTL_MS + 1
    });
    assert.equal(expiry.sweep()[0]?.reason, 'finished-rematch-window-ended');
    for (const socket of [alice, bob]) {
      const closed = socket.sent.find((m) => m.type === 'room.closed');
      assert.equal(closed.reason, 'finished-rematch-window-ended');
    }
  });

  it('keeps a finished room while a pending rematch vote is recent', () => {
    const rooms = createRoomStore();
    const created = rooms.createRoom({ discipline: 'nineball', hostUserId: 'alice' });
    const room = rooms.get(created.room.roomId);
    room.status = 'finished';
    const now = room.updatedAt + FINISHED_ROOM_TTL_MS + 10_000;
    room.rematchVotes = { 1: true, 2: null };
    room.updatedAt = now - 1000;
    const expiry = createPrivateRoomExpiry({
      rooms,
      hub: createRoomHub(rooms),
      config,
      now: () => now
    });
    assert.deepEqual(expiry.sweep(), []);
  });
});
