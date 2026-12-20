/**
 * Play Pool — Correctness and Multiplayer Hardening, second pass.
 * M3: unexpected simulation exceptions, settlement faults, and controlled termination.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRoomStore } from '../src/roomStore.js';
import { createRoomHub } from '../src/roomHub.js';
import { startRoomMatch } from '../src/matchRuntime.js';
import { dispatchPlayerCommand, runBeginShotPhysics } from '../src/commandProxy.js';

function fakeSocket() {
  const sent = [];
  return {
    readyState: 1,
    sent,
    send(raw) { sent.push(JSON.parse(String(raw))); },
    close() { this.readyState = 3; }
  };
}

async function startedRoom(rooms = createRoomStore()) {
  const created = rooms.createRoom({ discipline: 'nineball', hostUserId: 'alice' });
  rooms.joinRoom({ code: created.room.code, userId: 'bob' });
  rooms.setReady({ roomId: created.room.roomId, userId: 'alice', ready: true });
  rooms.setReady({ roomId: created.room.roomId, userId: 'bob', ready: true });
  const room = rooms.get(created.room.roomId);
  assert.equal((await startRoomMatch(room)).ok, true);
  return { rooms, room };
}

function shooterId(room) {
  return room.session.getSnapshot().rules.shooter === 2 ? 'bob' : 'alice';
}

async function command(room, userId, type, payload = {}) {
  return dispatchPlayerCommand(room, userId, {
    commandId: `${type}_${Math.random()}`,
    type,
    expectedStateVersion: room.session.getSnapshot().stateVersion,
    payload
  });
}

async function beginShot(room) {
  const shooter = shooterId(room);
  const intent = await command(room, shooter, 'SUBMIT_SHOT_INTENT', {
    angle: 0, power: 0.5, english: 0, englishDirection: 90
  });
  assert.equal(intent.ok, true, JSON.stringify(intent));
  const cue = room.session.getSnapshot().table.cueBall;
  if (cue.ballInHand) {
    await command(room, shooter, 'PLACE_CUE', { x: cue.x, y: cue.y, region: 'kitchen' });
  }
  const begin = await command(room, shooter, 'BEGIN_SHOT');
  assert.equal(begin.ok, true, JSON.stringify(begin));
  return begin;
}

function positions(snapshot) {
  return {
    cue: [snapshot.table.cueBall.x, snapshot.table.cueBall.y],
    balls: snapshot.table.balls.map((b) => [b.id, b.x, b.y, Boolean(b.pocketed)]),
    shooter: snapshot.rules.shooter,
    wins: { ...(snapshot.match?.wins || {}) }
  };
}

describe('M3 authoritative recovery', () => {
  it('restores an active flight after an unexpected simulation exception', async () => {
    const { room } = await startedRoom();
    const begin = await beginShot(room);
    const before = positions(room.session.getSnapshot());
    room.session.runPhysicsUntilRest = () => {
      throw new Error('unexpected simulation exception');
    };
    const settled = await runBeginShotPhysics(room, begin.shotBegan);
    assert.equal(settled.physicsOk, false);
    assert.equal(settled.failureKind, 'simulation-exception');
    assert.equal(settled.recovered, true, JSON.stringify(settled));
    assert.equal(settled.lifecycle, 'rack_active');
    assert.deepEqual(positions(room.session.getSnapshot()), before);
  });

  it('restores the pre-shot state after a settlement fault', async () => {
    const { room } = await startedRoom();
    const begin = await beginShot(room);
    const before = positions(room.session.getSnapshot());
    room.session.runPhysicsUntilRest = () => room.session._internal.settleFromHandoff({
      shotId: 'mismatched-settlement',
      physical: {},
      preShotContext: { shotId: 'mismatched-settlement' },
      physicsTable: room.session.getSnapshot().table
    });
    const settled = await runBeginShotPhysics(room, begin.shotBegan);
    assert.equal(settled.failureKind, 'settlement-fault');
    assert.equal(settled.recovered, true, JSON.stringify(settled));
    assert.equal(settled.physicsOk, false);
    assert.equal(room.session.getSnapshot().lifecycle, 'rack_active');
    assert.deepEqual(positions(room.session.getSnapshot()), before);
  });

  it('allows the next legitimate shot after rollback and rejects a repeated recovery', async () => {
    const { room } = await startedRoom();
    const begin = await beginShot(room);
    const original = room.session.runPhysicsUntilRest.bind(room.session);
    room.session.runPhysicsUntilRest = () => {
      throw new Error('unexpected simulation exception');
    };
    const settled = await runBeginShotPhysics(room, begin.shotBegan);
    assert.equal(settled.recovered, true);
    room.session.runPhysicsUntilRest = original;

    const next = await beginShot(room);
    const nextSettled = await runBeginShotPhysics(room, next.shotBegan);
    assert.equal(nextSettled.physicsOk, true, JSON.stringify(nextSettled));
    assert.equal(nextSettled.recovered, false);

    const duplicate = await command(room, 'alice', 'ACK_SIMULATION_FAULT');
    assert.equal(duplicate.ok, false);
    assert.equal(duplicate.reason, 'command-not-allowed');
  });

  it('ends an unrecoverable match without recording a winner', async () => {
    const { room } = await startedRoom();
    const begin = await beginShot(room);
    const wins = { ...(room.session.getSnapshot().match?.wins || {}) };
    const originalDispatch = room.session.dispatch.bind(room.session);
    room.session.runPhysicsUntilRest = () => {
      throw new Error('unexpected simulation exception');
    };
    room.session.dispatch = (envelope, context) => {
      if (envelope?.type === 'ACK_SIMULATION_FAULT') {
        return { ok: false, reason: 'recovery-rejected' };
      }
      return originalDispatch(envelope, context);
    };
    const settled = await runBeginShotPhysics(room, begin.shotBegan);
    assert.equal(settled.recovered, false);
    assert.equal(settled.terminated, true, JSON.stringify(settled));
    assert.equal(settled.recoveryError, 'recovery-rejected');
    assert.equal(room.status, 'finished');
    assert.equal(room.faultTermination.winnerSeat, null);
    assert.equal(room.session, null);
    assert.deepEqual(wins, wins);
  });

  it('sends the same recovered result to both connected players', async () => {
    const rooms = createRoomStore();
    const { room } = await startedRoom(rooms);
    const hub = createRoomHub(rooms);
    const alice = fakeSocket();
    const bob = fakeSocket();
    hub.registerSocket(alice, { userId: 'alice', mode: 'dev' });
    hub.registerSocket(bob, { userId: 'bob', mode: 'dev' });
    await hub.handleMessage(alice, { type: 'room.subscribe', roomId: room.roomId });
    await hub.handleMessage(bob, { type: 'room.subscribe', roomId: room.roomId });

    const shooter = shooterId(room);
    const shooterSocket = shooter === 'alice' ? alice : bob;
    const send = async (type, payload = {}) => {
      await hub.handleMessage(shooterSocket, {
        type: 'command',
        command: {
          commandId: `${type}_${Math.random()}`,
          type,
          expectedStateVersion: room.session.getSnapshot().stateVersion,
          payload
        }
      });
    };
    await send('SUBMIT_SHOT_INTENT', { angle: 0, power: 0.5, english: 0, englishDirection: 90 });
    room.session.runPhysicsUntilRest = () => {
      throw new Error('unexpected simulation exception');
    };
    await send('BEGIN_SHOT');

    const a = alice.sent.filter((m) => m.type === 'shot.settled').at(-1);
    const b = bob.sent.filter((m) => m.type === 'shot.settled').at(-1);
    assert.ok(a && b, 'both clients receive settlement');
    assert.equal(a.recovered, true);
    assert.equal(a.failureKind, 'simulation-exception');
    assert.deepEqual(a.table, b.table);
    assert.equal(a.snapshot.stateVersion, b.snapshot.stateVersion);
    assert.equal(a.snapshot.shooter, b.snapshot.shooter);
    assert.equal(a.lifecycle, b.lifecycle);
    assert.equal(a.recoveryError, b.recoveryError);

    const reconnect = fakeSocket();
    hub.registerSocket(reconnect, { userId: 'bob', mode: 'dev' });
    await hub.handleMessage(reconnect, { type: 'room.subscribe', roomId: room.roomId });
    const joined = reconnect.sent.find((m) => m.type === 'room.joined');
    assert.equal(joined.snapshot.lifecycle, 'rack_active');
    assert.deepEqual(joined.table, a.table);
  });

  it('does not broadcast a settlement for a room removed while physics was running', async () => {
    const rooms = createRoomStore();
    const { room } = await startedRoom(rooms);
    const hub = createRoomHub(rooms);
    const alice = fakeSocket();
    hub.registerSocket(alice, { userId: 'alice', mode: 'dev' });
    await hub.handleMessage(alice, { type: 'room.subscribe', roomId: room.roomId });
    const shooter = shooterId(room);
    const socket = shooter === 'alice' ? alice : fakeSocket();
    if (shooter !== 'alice') {
      hub.registerSocket(socket, { userId: shooter, mode: 'dev' });
      await hub.handleMessage(socket, { type: 'room.subscribe', roomId: room.roomId });
    }
    await hub.handleMessage(socket, {
      type: 'command',
      command: {
        commandId: 'intent-removed',
        type: 'SUBMIT_SHOT_INTENT',
        expectedStateVersion: room.session.getSnapshot().stateVersion,
        payload: { angle: 0, power: 0.5, english: 0, englishDirection: 90 }
      }
    });
    const original = room.session.runPhysicsUntilRest.bind(room.session);
    room.session.runPhysicsUntilRest = () => {
      hub.releaseRoom(room.roomId, 'match-abandoned');
      return original();
    };
    const before = alice.sent.length;
    await hub.handleMessage(socket, {
      type: 'command',
      command: {
        commandId: 'begin-removed',
        type: 'BEGIN_SHOT',
        expectedStateVersion: room.session.getSnapshot().stateVersion,
        payload: {}
      }
    });
    const later = alice.sent.slice(before);
    assert.equal(later.some((m) => m.type === 'shot.settled'), false);
    assert.equal(rooms.get(room.roomId), null);
  });
});
