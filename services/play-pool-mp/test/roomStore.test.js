import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRoomStore } from '../src/roomStore.js';

describe('play-pool-mp roomStore', () => {
  it('creates a room with host in seat 1', () => {
    const rooms = createRoomStore();
    const created = rooms.createRoom({
      discipline: 'tenball',
      hostUserId: 'u1',
      hostDisplayName: 'Host'
    });
    assert.equal(created.ok, true);
    assert.equal(created.room.seats[0].userId, 'u1');
    assert.equal(created.room.seats[1].userId, null);
    assert.ok(created.room.code.length >= 6);
  });

  it('joins via code into seat 2 and rejects a third player', () => {
    const rooms = createRoomStore();
    const created = rooms.createRoom({
      discipline: 'nineball',
      hostUserId: 'u1'
    });
    const joined = rooms.joinRoom({
      code: created.room.code,
      userId: 'u2',
      displayName: 'Guest'
    });
    assert.equal(joined.ok, true);
    assert.equal(joined.seat, 2);
    const third = rooms.joinRoom({
      code: created.room.code,
      userId: 'u3'
    });
    assert.equal(third.ok, false);
    assert.equal(third.reason, 'room-full');
  });

  it('reports bothReady only when both seats are ready', () => {
    const rooms = createRoomStore();
    const created = rooms.createRoom({
      discipline: 'eightball',
      hostUserId: 'a'
    });
    rooms.joinRoom({ code: created.room.code, userId: 'b' });
    const one = rooms.setReady({ roomId: created.room.roomId, userId: 'a', ready: true });
    assert.equal(one.bothReady, false);
    const two = rooms.setReady({ roomId: created.room.roomId, userId: 'b', ready: true });
    assert.equal(two.bothReady, true);
  });
});
