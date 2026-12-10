import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRoomStore } from '../src/roomStore.js';
import { createChallengeTables, RESULT_PAUSE_MS } from '../src/challengeTable.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function setup() {
  const rooms = createRoomStore();
  const sent = [];
  const hub = {
    broadcast: (roomId, msg) => sent.push({ to: '*', msg }),
    sendToUser: (roomId, userId, msg) => sent.push({ to: userId, msg }),
    userHasSocket: () => true,
    setUserSpectator: () => {},
    announceMatchStarted: () => {}
  };
  const challenge = createChallengeTables({ rooms, hub });
  const created = rooms.createRoom({ hostUserId: 'a', hostDisplayName: 'Ann', mode: 'public' });
  const room = rooms.get(created.room.roomId);
  return { rooms, room, challenge, sent };
}

describe('challenge table rotation', () => {
  it('winner stays, loser gets a rejoin offer, next in line is called', async () => {
    {
      const { room, challenge, sent } = setup();
      room.seats[1].userId = 'b';
      room.seats[1].displayName = 'Ben';
      room.queue.push({ userId: 'c', displayName: 'Cal', ticket: 't1', joinedAt: 0 });
      let snapshot = { match: { complete: false } };
      room.session = { getSnapshot: () => snapshot, dispose: () => {} };
      room.status = 'playing';

      challenge.onSessionProgress(room);
      assert.equal(room.seats[1].userId, 'b');

      snapshot = { match: { complete: true, winner: 1, matchId: 'm1' } };
      challenge.onSessionProgress(room);
      challenge.onSessionProgress(room);
      await sleep(RESULT_PAUSE_MS + 50);

      assert.equal(room.seats[0].userId, 'a');
      assert.equal(room.seats[1].userId, null);
      assert.deepEqual(room.streak, { userId: 'a', count: 1 });
      assert.equal(room.lastResult.forfeit, false);
      assert.ok(sent.some((s) => s.to === 'b' && s.msg.type === 'challenge.rejoin_offer'));
      assert.equal(room.callUp?.userId, 'c');
      assert.equal(sent.filter((s) => s.msg.rotation && s.to === '*').length, 1);

      const again = challenge.rejoinLine(room, { userId: 'b' });
      assert.ok(again.ok);
      assert.equal(room.queue.at(-1).userId, 'b');
      challenge.clearAllTimers(room.roomId);
    }
  });

  it('streak passes to a challenger who wins', async () => {
    {
      const { room, challenge } = setup();
      room.streak = { userId: 'a', count: 3 };
      room.seats[1].userId = 'b';
      room.seats[1].displayName = 'Ben';
      room.session = { getSnapshot: () => ({ match: { complete: true, winner: 2, matchId: 'm2' } }), dispose: () => {} };
      challenge.onSessionProgress(room);
      await sleep(RESULT_PAUSE_MS + 50);
      assert.equal(room.seats[0].userId, null);
      assert.deepEqual(room.streak, { userId: 'b', count: 1 });
      assert.equal(room.challengerSeat, 1);
      challenge.clearAllTimers(room.roomId);
    }
  });

  it('holder confirms before the next match; challenger cannot start it', async () => {
    const { room, challenge } = setup();
    room.queue.push({ userId: 'c', displayName: 'Cal', ticket: 't1', joinedAt: 0 });
    room.callUp = { userId: 'c', displayName: 'Cal', ticket: 't1', seat: 2, deadline: Date.now() + 1000 };
    const accepted = await challenge.acceptCall(room, 'c');
    assert.ok(accepted.ok);
    assert.equal(room.session, null);
    assert.deepEqual(room.pendingStart?.holderSeat, 1);

    assert.equal(challenge.confirmStart(room, 'c').ok, false);
    challenge.leaveSeat(room, 'c');
    assert.equal(room.pendingStart, null);
    challenge.clearAllTimers(room.roomId);
  });
});
