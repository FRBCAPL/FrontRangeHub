/**
 * Attach a server-owned GameSession to a locked room (both seats ready).
 * Uses the same createGameSession path as local Play Pool / Node tests.
 */
import { loadSessionApi } from './sessionImport.js';

export async function startRoomMatch(room, { breakerSeat = 1 } = {}) {
  if (!room) return { ok: false, reason: 'room-missing' };
  if (room.session) return { ok: false, reason: 'match-already-started' };
  if (!room.seats.every((s) => s.userId && s.ready)) {
    return { ok: false, reason: 'seats-not-ready' };
  }

  const breaker = Number(breakerSeat) === 2 ? 2 : 1;

  let api;
  try {
    api = await loadSessionApi();
  } catch (err) {
    return {
      ok: false,
      reason: 'session-import-failed',
      detail: err?.message || String(err)
    };
  }
  const {
    createGameSession,
    createCommandEnvelope,
    COMMAND_TYPES,
    SHIPPING_LOCAL_PROFILE
  } = api;
  if (typeof createGameSession !== 'function') {
    return { ok: false, reason: 'session-api-incomplete' };
  }

  const matchSeed = room.matchSeed || `mp_${room.roomId}_${Date.now()}`;
  let session;
  try {
    session = createGameSession({
      discipline: room.discipline,
      matchSeed,
      matchFormat: room.matchFormat,
      policyProfile: SHIPPING_LOCAL_PROFILE,
      players: [
        {
          id: room.seats[0].userId,
          seat: 1,
          controller: 'human',
          displayName: room.seats[0].displayName
        },
        {
          id: room.seats[1].userId,
          seat: 2,
          controller: 'human',
          displayName: room.seats[1].displayName
        }
      ],
      recoveryPolicy: { allowHostRestart: true }
    });
  } catch (err) {
    return {
      ok: false,
      reason: 'create-session-failed',
      detail: err?.message || String(err)
    };
  }

  const started = session.dispatch(
    createCommandEnvelope({
      commandId: `mp_start_${room.roomId}`,
      type: COMMAND_TYPES.START_MATCH,
      expectedStateVersion: session.getSnapshot().stateVersion,
      payload: { breakerSeat: breaker }
    }),
    { actorId: 'host', allowSystem: true, adapter: 'play-pool-mp' }
  );

  if (!started.ok) {
    return { ok: false, reason: 'start-match-failed', detail: started };
  }

  room.session = session;
  room.matchSeed = matchSeed;
  room.status = 'playing';
  room.updatedAt = Date.now();

  const snap = session.getSnapshot();
  return {
    ok: true,
    lifecycle: session.getLifecycle(),
    stateVersion: snap.stateVersion,
    sessionId: snap.sessionId,
    matchSeed
  };
}
