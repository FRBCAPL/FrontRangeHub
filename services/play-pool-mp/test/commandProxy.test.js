/**
 * Stage D — in-process command proxy (no WS).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRoomStore } from '../src/roomStore.js';
import { startRoomMatch } from '../src/matchRuntime.js';
import { dispatchPlayerCommand, runBeginShotPhysics } from '../src/commandProxy.js';

describe('commandProxy Stage D', () => {
  it('shooter can submit + begin; outsider and non-shooter rejected', async () => {
    const rooms = createRoomStore();
    const created = rooms.createRoom({
      discipline: 'nineball',
      hostUserId: 'alice',
      hostDisplayName: 'Alice'
    });
    rooms.joinRoom({
      code: created.room.code,
      userId: 'bob',
      displayName: 'Bob'
    });
    rooms.setReady({ roomId: created.room.roomId, userId: 'alice', ready: true });
    rooms.setReady({ roomId: created.room.roomId, userId: 'bob', ready: true });
    const room = rooms.get(created.room.roomId);
    const match = await startRoomMatch(room);
    assert.equal(match.ok, true);

    let version = room.session.getSnapshot().stateVersion;

    const outsider = await dispatchPlayerCommand(room, 'eve', {
      commandId: 'c0',
      type: 'SUBMIT_SHOT_INTENT',
      expectedStateVersion: version,
      payload: { angle: 0, power: 0.4, timingOffset: 0.5, strikeKind: 'human' }
    });
    assert.equal(outsider.ok, false);
    assert.equal(outsider.reason, 'not-a-seat');

    // Before any stroke — Bob is seated but not the breaker/shooter.
    const bobEarly = await dispatchPlayerCommand(room, 'bob', {
      commandId: 'c0b',
      type: 'SUBMIT_SHOT_INTENT',
      expectedStateVersion: version,
      payload: { angle: 0.2, power: 0.3, timingOffset: 0.5, strikeKind: 'human' }
    });
    assert.equal(bobEarly.ok, false, JSON.stringify(bobEarly));

    const intent = await dispatchPlayerCommand(room, 'alice', {
      commandId: 'c1',
      type: 'SUBMIT_SHOT_INTENT',
      expectedStateVersion: version,
      payload: {
        angle: 0,
        power: 0.5,
        timingOffset: 0.5,
        strikeKind: 'human',
        english: 0,
        englishDirection: 90
      }
    });
    assert.equal(intent.ok, true, JSON.stringify(intent));
    version = intent.snapshot.stateVersion;

    const begin = await dispatchPlayerCommand(room, 'alice', {
      commandId: 'c2',
      type: 'BEGIN_SHOT',
      expectedStateVersion: version,
      payload: {}
    });
    assert.equal(begin.ok, true, JSON.stringify(begin));
    assert.ok(begin.table);
    assert.ok(begin.snapshot);
    assert.ok(begin.shotBegan, 'shotBegan required for Stage E sync');
    assert.ok(begin.shotBegan.strike, 'resolved strike required');
    assert.equal(typeof begin.shotBegan.strike.vx, 'number');
    assert.equal(typeof begin.shotBegan.strike.vy, 'number');
    assert.ok(begin.shotBegan.tableBefore?.cueBall, 'tableBefore required');
    // BEGIN_SHOT returns before authoritative physics; settlement follows separately.
    assert.equal(begin.needsPhysics, true);
    assert.equal(begin.shotSettled, null);
    const settled = await runBeginShotPhysics(room, begin.shotBegan);
    assert.equal(settled.physicsOk, true, JSON.stringify(settled));
    assert.ok(settled.snapshot);
  });

  it('rejects host-only command types', async () => {
    const rooms = createRoomStore();
    const created = rooms.createRoom({
      discipline: 'eightball',
      hostUserId: 'alice'
    });
    rooms.joinRoom({ code: created.room.code, userId: 'bob' });
    rooms.setReady({ roomId: created.room.roomId, userId: 'alice', ready: true });
    rooms.setReady({ roomId: created.room.roomId, userId: 'bob', ready: true });
    const room = rooms.get(created.room.roomId);
    assert.equal((await startRoomMatch(room)).ok, true);

    const blocked = await dispatchPlayerCommand(room, 'alice', {
      commandId: 'host1',
      type: 'START_MATCH',
      expectedStateVersion: room.session.getSnapshot().stateVersion,
      payload: {}
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.reason, 'command-not-allowed');
  });
});
