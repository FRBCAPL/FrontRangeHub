/**
 * Play Pool — Correctness and Multiplayer Hardening.
 * M3: authoritative simulation faults are reported and recovered by the server.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRoomStore } from '../src/roomStore.js';
import { startRoomMatch } from '../src/matchRuntime.js';
import { dispatchPlayerCommand, runBeginShotPhysics } from '../src/commandProxy.js';
import { loadSessionApi } from '../src/sessionImport.js';

async function startedRoom() {
  const rooms = createRoomStore();
  const created = rooms.createRoom({ discipline: 'nineball', hostUserId: 'alice' });
  rooms.joinRoom({ code: created.room.code, userId: 'bob' });
  rooms.setReady({ roomId: created.room.roomId, userId: 'alice', ready: true });
  rooms.setReady({ roomId: created.room.roomId, userId: 'bob', ready: true });
  const room = rooms.get(created.room.roomId);
  assert.equal((await startRoomMatch(room)).ok, true);
  return room;
}

async function beginShot(room, userId = 'alice') {
  const shooter = room.session.getSnapshot().rules.shooter === 2 ? 'bob' : 'alice';
  void userId;
  const intent = await dispatchPlayerCommand(room, shooter, {
    commandId: `intent_${Math.random()}`,
    type: 'SUBMIT_SHOT_INTENT',
    expectedStateVersion: room.session.getSnapshot().stateVersion,
    payload: { angle: 0, power: 0.8, english: 0, englishDirection: 90 }
  });
  assert.equal(intent.ok, true, JSON.stringify(intent));
  const place = await dispatchPlayerCommand(room, shooter, {
    commandId: `place_${Math.random()}`,
    type: 'PLACE_CUE',
    expectedStateVersion: room.session.getSnapshot().stateVersion,
    payload: {
      x: room.session.getSnapshot().table.cueBall.x,
      y: room.session.getSnapshot().table.cueBall.y,
      region: 'kitchen'
    }
  });
  void place;
  const begin = await dispatchPlayerCommand(room, shooter, {
    commandId: `begin_${Math.random()}`,
    type: 'BEGIN_SHOT',
    expectedStateVersion: room.session.getSnapshot().stateVersion,
    payload: {}
  });
  return begin;
}

describe('M3 online physics failure handling', () => {
  it('reports a successful authoritative simulation as successful', async () => {
    const room = await startedRoom();
    const begin = await beginShot(room);
    assert.equal(begin.ok, true, JSON.stringify(begin));
    assert.equal(begin.needsPhysics, true);
    const settled = await runBeginShotPhysics(room, begin.shotBegan);
    assert.equal(settled.physicsOk, true, JSON.stringify(settled));
    assert.equal(settled.physicsError, null);
    assert.equal(settled.recovered, false);
    assert.ok(settled.snapshot);
  });

  it('rejects recovery commands sent by players', async () => {
    const room = await startedRoom();
    for (const type of ['ACK_SIMULATION_FAULT', 'ACK_SETTLEMENT_FAULT']) {
      const result = await dispatchPlayerCommand(room, 'alice', {
        commandId: `recover_${type}`,
        type,
        expectedStateVersion: room.session.getSnapshot().stateVersion,
        payload: {}
      });
      assert.equal(result.ok, false);
      assert.equal(result.reason, 'command-not-allowed');
    }
  });

  it('recovers an authoritative simulation fault to the pre-shot state without scoring', async () => {
    const api = await loadSessionApi();
    const room = await startedRoom();
    const begin = await beginShot(room);
    assert.equal(begin.ok, true, JSON.stringify(begin));
    const before = room.session.getSnapshot();
    const winsBefore = { ...(before.match?.wins || {}) };

    const original = room.session.runPhysicsUntilRest.bind(room.session);
    // Force the authoritative flight to hit its step limit.
    room.session.runPhysicsUntilRest = () => original({ maxFrames: 1 });

    const settled = await runBeginShotPhysics(room, begin.shotBegan);
    assert.equal(settled.physicsOk, false);
    assert.equal(settled.physicsError, 'step-limit');
    assert.equal(settled.recovered, true, JSON.stringify(settled));
    const after = room.session.getSnapshot();
    assert.equal(after.lifecycle, 'rack_active');
    assert.deepEqual({ ...(after.match?.wins || {}) }, winsBefore);
    assert.deepEqual(
      after.table.balls.map((b) => [b.id, b.x, b.y, Boolean(b.pocketed)]),
      before.table.balls.map((b) => [b.id, b.x, b.y, Boolean(b.pocketed)])
    );

    const repeat = room.session.dispatch(
      api.createCommandEnvelope({
        commandId: 'repeat-recovery',
        type: api.COMMAND_TYPES.ACK_SIMULATION_FAULT,
        expectedStateVersion: after.stateVersion,
        payload: {}
      }),
      { actorId: 'host', allowSystem: true }
    );
    assert.equal(repeat.ok, false);
    assert.deepEqual({ ...(room.session.getSnapshot().match?.wins || {}) }, winsBefore);
  });
});