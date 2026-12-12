import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRoomStore } from '../src/roomStore.js';
import { createRoomHub } from '../src/roomHub.js';

function fakeSocket() {
  const sent = [];
  return {
    readyState: 1,
    sent,
    send(raw) {
      try {
        sent.push(JSON.parse(String(raw)));
      } catch {
        sent.push(raw);
      }
    }
  };
}

function seatConnected(room, userId) {
  return Boolean(room.seats.find((s) => s.userId === userId)?.connected);
}

describe('play-pool-mp room hub presence refresh', () => {
  it('keeps the seat connected when an old socket closes after rejoin', async () => {
    const rooms = createRoomStore();
    const hub = createRoomHub(rooms, { reconnectGraceMs: 30_000 });
    const created = rooms.createRoom({
      discipline: 'eightball',
      hostUserId: 'host',
      hostDisplayName: 'Host'
    });
    rooms.joinRoom({ code: created.room.code, userId: 'guest', displayName: 'Guest' });
    const room = rooms.get(created.room.roomId);
    room.status = 'playing';
    room.session = {
      getSnapshot: () => ({ lifecycle: 'awaiting_shot', matchFormat: { type: 'single' }, match: { complete: false } }),
      dispose: () => {}
    };

    const hostOld = fakeSocket();
    const guest = fakeSocket();
    hub.registerSocket(hostOld, { userId: 'host', mode: 'dev', displayName: 'Host' });
    hub.registerSocket(guest, { userId: 'guest', mode: 'dev', displayName: 'Guest' });
    await hub.handleMessage(hostOld, { type: 'room.subscribe', roomId: room.roomId });
    await hub.handleMessage(guest, { type: 'room.subscribe', roomId: room.roomId });
    assert.equal(seatConnected(room, 'host'), true);
    assert.equal(seatConnected(room, 'guest'), true);

    // Host refreshes: new socket subscribes while the old tab is still closing.
    const hostNew = fakeSocket();
    hub.registerSocket(hostNew, { userId: 'host', mode: 'dev', displayName: 'Host' });
    await hub.handleMessage(hostNew, { type: 'room.subscribe', roomId: room.roomId });
    assert.equal(seatConnected(room, 'host'), true);

    guest.sent.length = 0;
    hub.onClose(hostOld);

    assert.equal(seatConnected(room, 'host'), true, 'old close must not mark a rejoined seat away');
    assert.equal(
      guest.sent.some((m) => m.type === 'room.state' && m.room?.seats?.some((s) => s.userId === 'host' && s.connected === false)),
      false,
      'peer must not receive a stale disconnected room.state'
    );
    assert.equal(rooms.publicRoom(room).seats.find((s) => s.userId === 'host')?.reconnectMsLeft, null);
  });

  it('marks the seat away when the last socket for that seat closes', async () => {
    const rooms = createRoomStore();
    const hub = createRoomHub(rooms, { reconnectGraceMs: 30_000 });
    const created = rooms.createRoom({
      discipline: 'eightball',
      hostUserId: 'host',
      hostDisplayName: 'Host'
    });
    rooms.joinRoom({ code: created.room.code, userId: 'guest', displayName: 'Guest' });
    const room = rooms.get(created.room.roomId);
    room.status = 'playing';
    room.session = {
      getSnapshot: () => ({ lifecycle: 'awaiting_shot', matchFormat: { type: 'single' }, match: { complete: false } }),
      dispose: () => {}
    };

    const host = fakeSocket();
    const guest = fakeSocket();
    hub.registerSocket(host, { userId: 'host', mode: 'dev', displayName: 'Host' });
    hub.registerSocket(guest, { userId: 'guest', mode: 'dev', displayName: 'Guest' });
    await hub.handleMessage(host, { type: 'room.subscribe', roomId: room.roomId });
    await hub.handleMessage(guest, { type: 'room.subscribe', roomId: room.roomId });

    guest.sent.length = 0;
    hub.onClose(host);

    assert.equal(seatConnected(room, 'host'), false);
    const states = guest.sent.filter((m) => m.type === 'room.state');
    assert.ok(states.length >= 1);
    assert.equal(states[0].room.seats.find((s) => s.userId === 'host')?.connected, false);
    // leaveChannel broadcasts first; onSeatSocketClosed then adds the reconnect countdown.
    assert.ok(rooms.publicRoom(room).seats.find((s) => s.userId === 'host')?.reconnectMsLeft > 0);
  });
});
