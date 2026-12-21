import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRoomStore } from '../src/roomStore.js';
import { createRoomHub } from '../src/roomHub.js';
import { startRoomMatch } from '../src/matchRuntime.js';
import { signSavedMatch, verifySavedMatch } from '../src/savedMatchToken.js';
import { privateRoomExpiryReason } from '../src/privateRoomExpiry.js';

function fakeSocket() {
  const sent = [];
  return {
    readyState: 1,
    sent,
    send(raw) {
      sent.push(JSON.parse(String(raw)));
    }
  };
}

function last(socket, type) {
  return [...socket.sent].reverse().find((m) => m.type === type) || null;
}

async function livePrivateMatch({ mode = 'private' } = {}) {
  const rooms = createRoomStore();
  const hub = createRoomHub(rooms, { reconnectGraceMs: 30 });
  const created = rooms.createRoom({ discipline: 'nineball', hostUserId: 'host', hostDisplayName: 'Host', mode });
  const room = rooms.get(created.room.roomId);
  if (mode === 'public') {
    room.seats[1].userId = 'guest';
    room.seats[1].displayName = 'Guest';
  } else {
    rooms.joinRoom({ code: created.room.code, userId: 'guest', displayName: 'Guest' });
  }
  room.seats.forEach((s) => { s.ready = true; s.connected = true; });
  const started = await startRoomMatch(room, { breakerSeat: 1 });
  assert.equal(started.ok, true, JSON.stringify(started));
  hub.onMatchStarted(room);

  const host = fakeSocket();
  const guest = fakeSocket();
  hub.registerSocket(host, { userId: 'host', mode: 'dev', displayName: 'Host' });
  hub.registerSocket(guest, { userId: 'guest', mode: 'dev', displayName: 'Guest' });
  await hub.handleMessage(host, { type: 'room.subscribe', roomId: room.roomId });
  await hub.handleMessage(guest, { type: 'room.subscribe', roomId: room.roomId });
  return { rooms, hub, room, host, guest };
}

async function agreeToSave(ctx) {
  const { hub, host, guest, room } = ctx;
  await hub.handleMessage(host, { type: 'pause.request' });
  const request = last(guest, 'pause.requested');
  assert.equal(request?.byUserId, 'host');
  await hub.handleMessage(guest, { type: 'pause.respond', accept: true });
  const storeHost = last(host, 'pause.store');
  const storeGuest = last(guest, 'pause.store');
  assert.ok(storeHost?.token);
  assert.equal(storeHost.token, storeGuest.token);
  await hub.handleMessage(host, { type: 'pause.stored', saveId: storeHost.saveId, ok: true });
  assert.equal(Boolean(room.paused), false, 'one stored copy is not enough to pause');
  await hub.handleMessage(guest, { type: 'pause.stored', saveId: storeGuest.saveId, ok: true });
  return storeHost.token;
}

describe('private match save and pause by agreement', () => {
  it('saves only after the opponent accepts and both copies are stored', async () => {
    const ctx = await livePrivateMatch();
    const token = await agreeToSave(ctx);
    assert.equal(ctx.room.paused, true);
    assert.equal(last(ctx.host, 'pause.saved')?.token, token);
    assert.equal(last(ctx.guest, 'pause.saved')?.token, token);
    const verified = verifySavedMatch(token);
    assert.equal(verified.ok, true);
    assert.equal(verified.payload.roomId, ctx.room.roomId);
    assert.deepEqual(verified.payload.seats.map((s) => s.userId), ['host', 'guest']);
  });

  it('continues the match when the opponent declines', async () => {
    const { hub, host, guest, room } = await livePrivateMatch();
    await hub.handleMessage(host, { type: 'pause.request' });
    await hub.handleMessage(guest, { type: 'command', command: { commandId: 'blocked', type: 'BEGIN_SHOT' } });
    assert.equal(last(guest, 'command.result')?.reason, 'pause-request-pending');
    await hub.handleMessage(guest, { type: 'pause.respond', accept: false });
    assert.ok(last(host, 'pause.declined'));
    assert.equal(Boolean(room.paused), false);
    assert.equal(room.pauseRequest, null);
    assert.equal(last(host, 'pause.store'), null);
  });

  it('does not forfeit when a player leaves a saved match', async () => {
    const ctx = await livePrivateMatch();
    await agreeToSave(ctx);
    await ctx.hub.handleMessage(ctx.host, { type: 'match.leave' });
    ctx.hub.onClose(ctx.host);
    ctx.hub.onClose(ctx.guest);
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.equal(ctx.room.forfeit || null, null);
    assert.equal(privateRoomExpiryReason(ctx.room, { now: Date.now() + 60 * 60 * 1000 }), null);
  });

  it('restores a saved match after the server lost the room, once both players resume', async () => {
    const ctx = await livePrivateMatch();
    const token = await agreeToSave(ctx);
    const before = ctx.room.session.getSnapshot();
    ctx.hub.onClose(ctx.host);
    ctx.hub.onClose(ctx.guest);

    // A restarted server has no rooms in memory.
    const rooms = createRoomStore();
    const hub = createRoomHub(rooms, { reconnectGraceMs: 30 });
    const host = fakeSocket();
    const guest = fakeSocket();
    const stranger = fakeSocket();
    hub.registerSocket(host, { userId: 'host', mode: 'dev' });
    hub.registerSocket(guest, { userId: 'guest', mode: 'dev' });
    hub.registerSocket(stranger, { userId: 'stranger', mode: 'dev' });

    await hub.handleMessage(stranger, { type: 'pause.resume', token });
    assert.equal(last(stranger, 'pause.resume.result')?.reason, 'not-a-saved-player');

    const tampered = `${token.slice(0, -2)}xx`;
    await hub.handleMessage(host, { type: 'pause.resume', token: tampered });
    assert.equal(last(host, 'pause.resume.result')?.reason, 'invalid-saved-match');

    await hub.handleMessage(host, { type: 'pause.resume', token });
    assert.equal(last(host, 'pause.resume.result')?.waiting, true);
    assert.equal(rooms.get(ctx.room.roomId), null, 'the room waits for both players');

    await hub.handleMessage(guest, { type: 'pause.resume', token });
    const room = rooms.get(ctx.room.roomId);
    assert.ok(room, 'room restored from the signed copy');
    assert.equal(last(host, 'room.joined')?.seat, 1);
    assert.equal(last(guest, 'room.joined')?.seat, 2);
    assert.ok(last(host, 'pause.resumed'));
    assert.equal(room.paused, false);
    assert.equal(room.forfeit || null, null);
    const after = room.session.getSnapshot();
    assert.equal(after.sessionId, before.sessionId);
    assert.equal(after.stateVersion, before.stateVersion);
    assert.deepEqual(after.table, before.table);
    assert.ok(last(host, 'pause.updated')?.token, 'players receive a current signed copy while play continues');
  });

  it('rejects saving on a public challenge table', async () => {
    const { hub, host, room } = await livePrivateMatch({ mode: 'public' });
    await hub.handleMessage(host, { type: 'pause.request' });
    assert.equal(last(host, 'pause.error')?.reason, 'public-table-leave-forfeits');
    assert.equal(room.pauseRequest || null, null);
  });

  it('rejects a signed copy whose contents were changed', () => {
    const signed = signSavedMatch({
      kind: 'private-match-save',
      version: 1,
      roomId: 'room_x',
      seats: [{ seat: 1, userId: 'a' }, { seat: 2, userId: 'b' }],
      checkpoint: {}
    });
    assert.equal(verifySavedMatch(signed.token).ok, true);
    const [body, sig] = signed.token.split('.');
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    payload.seats[1].userId = 'intruder';
    const changed = Buffer.from(JSON.stringify(payload)).toString('base64url');
    assert.equal(verifySavedMatch(`${changed}.${sig}`).ok, false);
  });
});
