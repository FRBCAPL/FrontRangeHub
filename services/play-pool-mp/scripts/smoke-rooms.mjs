/**
 * Stage C smoke — create / join / ready / start GameSession (HTTP only).
 */
import { createRoomStore } from '../src/roomStore.js';
import { startRoomMatch } from '../src/matchRuntime.js';

const rooms = createRoomStore();

const created = rooms.createRoom({
  discipline: 'eightball',
  matchFormat: { type: 'race', length: 3 },
  hostUserId: 'alice',
  hostDisplayName: 'Alice'
});
if (!created.ok) {
  console.error(created);
  process.exit(1);
}

const joined = rooms.joinRoom({
  code: created.room.code,
  userId: 'bob',
  displayName: 'Bob'
});
if (!joined.ok) {
  console.error(joined);
  process.exit(1);
}

rooms.setReady({ roomId: created.room.roomId, userId: 'alice', ready: true });
const ready = rooms.setReady({ roomId: created.room.roomId, userId: 'bob', ready: true });
if (!ready.ok || !ready.bothReady) {
  console.error('ready failed', ready);
  process.exit(1);
}

const room = rooms.get(created.room.roomId);
const match = await startRoomMatch(room);
if (!match.ok) {
  console.error(match);
  process.exit(1);
}

console.log(JSON.stringify({
  ok: true,
  stage: 'C',
  roomId: created.room.roomId,
  code: created.room.code,
  discipline: created.room.discipline,
  lifecycle: match.lifecycle,
  stateVersion: match.stateVersion,
  sessionId: match.sessionId
}, null, 2));
