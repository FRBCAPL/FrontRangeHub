/**
 * Play Pool — Correctness and Multiplayer Hardening.
 * H2: subsequent online rack breakers follow the configured break rule on the server.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRoomStore } from '../src/roomStore.js';
import { createRoomHub } from '../src/roomHub.js';
import { startRoomMatch } from '../src/matchRuntime.js';
import { dispatchHostNextGame } from '../src/commandProxy.js';
import { attachTestHarness } from '../../../src/components/tenball/session/testHarness.js';
import { resolveNextBreakerSeat } from '../../../src/components/tenball/session/matchLifecycle.js';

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

async function roomAtCompletedRack(breakRule, breakerSeat = 1) {
  const rooms = createRoomStore();
  const created = rooms.createRoom({
    discipline: 'nineball',
    matchFormat: { type: 'race', length: 3, breakRule },
    hostUserId: 'alice'
  });
  rooms.joinRoom({ code: created.room.code, userId: 'bob' });
  rooms.setReady({ roomId: created.room.roomId, userId: 'alice', ready: true });
  rooms.setReady({ roomId: created.room.roomId, userId: 'bob', ready: true });
  const room = rooms.get(created.room.roomId);
  assert.equal((await startRoomMatch(room, { breakerSeat })).ok, true);

  const harness = attachTestHarness(room.session);
  const opening = (room.session.getSnapshot().table.balls || []).map((b) => ({
    ...b,
    pocketed: false,
    wasPocketedBeforeShot: false,
    visible: true
  }));
  const left = harness.injectPhysicalAndSettle({
    physical: {
      contactMade: true,
      firstBallHitId: 1,
      railAfterContact: true,
      objectCushionIds: [1],
      pocketed: [],
      table: { cueBall: { visible: true }, balls: opening }
    },
    ctx: { isBreakShot: true }
  });
  assert.equal(left.ok, true, JSON.stringify(left.errors));
  const balls = opening.map((b) => ({ ...b }));
  for (const b of balls) {
    if (b.id !== 9) {
      b.pocketed = true;
      b.wasPocketedBeforeShot = true;
      b.visible = false;
    } else {
      b.pocketed = true;
      b.wasPocketedBeforeShot = false;
      b.visible = false;
      b.pocketedPocket = 'top-right';
    }
  }
  const win = harness.injectPhysicalAndSettle({
    physical: {
      contactMade: true,
      firstBallHitId: 9,
      railAfterContact: true,
      objectCushionIds: [9],
      pocketed: [{ id: 9, pocketId: 'top-right' }],
      table: { cueBall: { visible: true }, balls }
    },
    ctx: { isBreakShot: false, lowestIdAtStrokeStart: 9 }
  });
  assert.equal(win.ok, true, JSON.stringify(win.errors));
  assert.equal(room.session.getLifecycle(), 'game_complete');
  return { rooms, room };
}

function expectedBreaker(room, breakRule) {
  const match = room.session.getSnapshot().match;
  return resolveNextBreakerSeat({
    breakRule,
    lastBreaker: match.lastBreaker,
    winner: match.lastWinner
  });
}

describe('H2 server-authoritative online next-rack breaker', () => {
  for (const breakRule of ['alternate', 'winner', 'loser']) {
    it(`ignores a client breaker override under the ${breakRule} break rule`, async () => {
      const { room } = await roomAtCompletedRack(breakRule);
      const expected = expectedBreaker(room, breakRule);
      const override = expected === 1 ? 2 : 1;
      const result = await dispatchHostNextGame(room, { breakerSeat: override });
      assert.equal(result.ok, true, JSON.stringify(result));
      assert.equal(room.session.getSnapshot().match.lastBreaker, expected);
      assert.equal(room.session.getSnapshot().rules.shooter, expected);
    });
  }

  it('ignores breakerSeat sent with match.next_game over the room hub', async () => {
    const breakRule = 'alternate';
    const { rooms, room } = await roomAtCompletedRack(breakRule);
    const expected = expectedBreaker(room, breakRule);
    const hub = createRoomHub(rooms);
    const socket = fakeSocket();
    hub.registerSocket(socket, { userId: 'bob', mode: 'dev', displayName: 'Bob' });
    await hub.handleMessage(socket, { type: 'room.subscribe', roomId: room.roomId });
    await hub.handleMessage(socket, {
      type: 'match.next_game',
      commandId: 'next-override',
      breakerSeat: expected === 1 ? 2 : 1
    });
    const reply = socket.sent.find((m) => m.type === 'command.result' && m.commandId === 'next-override');
    assert.equal(reply?.ok, true, JSON.stringify(reply));
    assert.equal(room.session.getSnapshot().match.lastBreaker, expected);
  });

  it('rejects next-game requests from users who are not seated', async () => {
    const { rooms, room } = await roomAtCompletedRack('winner');
    const before = room.session.getSnapshot().match.gameId;
    const hub = createRoomHub(rooms);
    const socket = fakeSocket();
    hub.registerSocket(socket, { userId: 'outsider', mode: 'dev', displayName: 'Outsider' });
    socket.roomId = room.roomId;
    await hub.handleMessage(socket, { type: 'room.subscribe', roomId: room.roomId });
    await hub.handleMessage(socket, { type: 'match.next_game', commandId: 'outsider-next', breakerSeat: 2 });
    assert.equal(room.session.getSnapshot().match.gameId, before);
    assert.equal(room.session.getLifecycle(), 'game_complete');
  });
});