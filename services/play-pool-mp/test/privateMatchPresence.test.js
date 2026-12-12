import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRoomStore } from '../src/roomStore.js';
import { createPrivateMatchPresence, isPrivateMatchLive } from '../src/privateMatchPresence.js';

function liveRoom(rooms, { lifecycle = 'awaiting_shot', format = { type: 'single' }, complete = false } = {}) {
  const created = rooms.createRoom({ discipline: 'eightball', hostUserId: 'host', hostDisplayName: 'Host' });
  rooms.joinRoom({ code: created.room.code, userId: 'guest', displayName: 'Guest' });
  const room = rooms.get(created.room.roomId);
  room.status = 'playing';
  let disposed = false;
  room.session = {
    getSnapshot: () => ({ lifecycle, matchFormat: format, match: { complete, wins: { 1: 0, 2: 1 } } }),
    dispose: () => { disposed = true; }
  };
  return { room, wasDisposed: () => disposed };
}

function fakeHub() {
  const sent = [];
  const online = new Set(['host', 'guest']);
  return {
    sent,
    online,
    hub: {
      broadcast: (_roomId, msg) => sent.push(msg),
      userHasSocket: (_roomId, userId) => online.has(userId)
    }
  };
}

describe('play-pool-mp private match presence', () => {
  it('lets a seated player rejoin a started match by code, but not a stranger', () => {
    const rooms = createRoomStore();
    const { room } = liveRoom(rooms);
    const back = rooms.joinRoom({ code: room.code, userId: 'host' });
    assert.equal(back.ok, true);
    assert.equal(back.rejoined, true);
    assert.equal(back.seat, 1);
    const stranger = rooms.joinRoom({ code: room.code, userId: 'someone' });
    assert.equal(stranger.reason, 'room-not-joinable');
    room.status = 'finished';
    assert.equal(rooms.joinRoom({ code: room.code, userId: 'someone' }).reason, 'match-ended');
  });

  it('treats a decided series as not live', () => {
    const rooms = createRoomStore();
    assert.equal(isPrivateMatchLive(liveRoom(rooms).room), true);
    assert.equal(isPrivateMatchLive(liveRoom(rooms, { lifecycle: 'game_complete' }).room), false);
    assert.equal(isPrivateMatchLive(liveRoom(rooms, {
      lifecycle: 'game_complete',
      format: { type: 'race', to: 3 }
    }).room), true);
    assert.equal(isPrivateMatchLive(liveRoom(rooms, { complete: true }).room), false);
  });

  it('deliberate leave forfeits immediately to the other seat', () => {
    const rooms = createRoomStore();
    const { room, wasDisposed } = liveRoom(rooms);
    const { hub, sent } = fakeHub();
    const presence = createPrivateMatchPresence({ rooms, hub });
    const res = presence.leave(room, 'host');
    assert.equal(res.ok, true);
    assert.equal(room.status, 'finished');
    assert.equal(room.forfeit.winnerSeat, 2);
    assert.equal(room.forfeit.reason, 'left');
    assert.equal(wasDisposed(), true);
    assert.equal(sent.at(-1).type, 'match.forfeit');
    assert.equal(rooms.publicRoom(room).forfeit.winnerName, 'Guest');
    assert.equal(presence.leave(room, 'guest').ok, false);
  });

  it('holds the seat during the reconnect window and forfeits when it runs out', async () => {
    const rooms = createRoomStore();
    const { room } = liveRoom(rooms);
    const { hub, online } = fakeHub();
    const presence = createPrivateMatchPresence({ rooms, hub, graceMs: 30 });
    online.delete('host');
    presence.onSeatSocketClosed(room, 'host');
    const left = rooms.publicRoom(room).seats[0].reconnectMsLeft;
    assert.ok(left > 0 && left <= 30);
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(room.forfeit?.reason, 'timeout');
    assert.equal(room.forfeit.winnerSeat, 2);
  });

  it('cancels the forfeit when the player reconnects in time', async () => {
    const rooms = createRoomStore();
    const { room } = liveRoom(rooms);
    const { hub, online } = fakeHub();
    const presence = createPrivateMatchPresence({ rooms, hub, graceMs: 30 });
    online.delete('guest');
    presence.onSeatSocketClosed(room, 'guest');
    online.add('guest');
    presence.onSeatReturned(room, 'guest');
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(room.forfeit, undefined);
    assert.equal(room.status, 'playing');
    assert.equal(rooms.publicRoom(room).seats[1].reconnectMsLeft, null);
  });

  it('does not award a win when both players are gone', async () => {
    const rooms = createRoomStore();
    const { room } = liveRoom(rooms);
    const { hub, online } = fakeHub();
    const presence = createPrivateMatchPresence({ rooms, hub, graceMs: 30 });
    online.clear();
    presence.onSeatSocketClosed(room, 'host');
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(room.forfeit, undefined);
  });
});
