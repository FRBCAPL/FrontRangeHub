/**
 * Private online matches: both players agree before a match is saved and paused.
 *
 * 1. One player asks to save and pause. Play waits for the answer.
 * 2. The opponent accepts or declines. A decline continues the match.
 * 3. After acceptance, both players receive a signed copy and confirm that
 *    their browser stored it. Only then is the match paused.
 * 4. Leaving a paused match does not forfeit.
 * 5. Resuming needs both players to bring their saved copy back. Play resumes
 *    from the newest copy once both players are at the table.
 *
 * Public challenge tables never save: leaving one is a forfeit.
 */
import crypto from 'node:crypto';
import { exportAuthorityCheckpoint, isResumableActiveCheckpoint } from '../../../src/components/tenball/session/persist/sessionSnapshot.js';
import { createSessionFromCheckpoint } from '../../../src/components/tenball/session/persist/hydrateSession.js';
import { signSavedMatch, verifySavedMatch, savedMatchIncludesUser } from './savedMatchToken.js';
import { isPrivateMatchLive } from './privateMatchPresence.js';

const STORE_ACK_TIMEOUT_MS = 20000;

function lifecycleOf(session) {
  try {
    return typeof session?.getLifecycle === 'function'
      ? session.getLifecycle()
      : session?.getSnapshot?.()?.lifecycle || null;
  } catch {
    return null;
  }
}

function versionOf(payload) {
  return Number(payload?.checkpoint?.authority?.stateVersion) || 0;
}

function newer(a, b) {
  if (!b) return a;
  if (!a) return b;
  if (versionOf(a) !== versionOf(b)) return versionOf(a) > versionOf(b) ? a : b;
  return Number(a.savedAt || 0) >= Number(b.savedAt || 0) ? a : b;
}

export function createPrivateMatchPause({ rooms, hub, now = () => Date.now() }) {
  /** roomId -> Map<userId, { payload, socket }> while players upload copies of a missing room. */
  const resumeUploads = new Map();

  function seatedUsers(room) {
    return (room.seats || []).filter((s) => s.userId).map((s) => s.userId);
  }

  function sendToSeats(room, message, excludeSpectators = true) {
    void excludeSpectators;
    for (const userId of seatedUsers(room)) hub.sendToUser(room.roomId, userId, message);
  }

  function buildPayload(room, checkpoint, saveId) {
    return {
      kind: 'private-match-save',
      version: 1,
      saveId,
      roomId: room.roomId,
      code: room.code,
      inviteToken: room.inviteToken,
      discipline: room.discipline,
      matchFormat: room.matchFormat,
      allowSpectators: Boolean(room.allowSpectators),
      seats: room.seats.map((s) => ({
        seat: s.seat,
        userId: s.userId,
        displayName: s.displayName
      })),
      savedAt: now(),
      checkpoint
    };
  }

  function signedCopy(room, saveId = room.savedMatchId) {
    const exported = exportAuthorityCheckpoint(room.session, {
      history: [],
      presentation: {
        playerNames: {
          1: room.seats[0]?.displayName || 'Player 1',
          2: room.seats[1]?.displayName || 'Player 2'
        },
        vsComputer: false
      }
    });
    if (!exported.ok) return exported;
    if (!isResumableActiveCheckpoint(exported.checkpoint)) {
      return { ok: false, reason: 'not-resumable' };
    }
    const payload = buildPayload(room, exported.checkpoint, saveId);
    const signed = signSavedMatch(payload);
    if (!signed.ok) return signed;
    return { ok: true, token: signed.token, payload };
  }

  function clearRequest(room, reason) {
    const had = Boolean(room.pauseRequest || room.pausePendingSave);
    if (room.pausePendingSave?.timer) clearTimeout(room.pausePendingSave.timer);
    room.pauseRequest = null;
    room.pausePendingSave = null;
    if (had && reason) {
      sendToSeats(room, { type: 'pause.cancelled', reason, roomId: room.roomId });
    }
  }

  function reject(socket, reason, type = 'pause.error') {
    hub.send(socket, { type, ok: false, reason });
  }

  function request(socket, room, userId) {
    if (!room) return reject(socket, 'not-in-room');
    if (room.mode === 'public') return reject(socket, 'public-table-leave-forfeits');
    if (!room.seats.some((s) => s.userId === userId)) return reject(socket, 'not-a-seat');
    if (!isPrivateMatchLive(room) || room.paused) return reject(socket, 'pause-not-available');
    if (room.pauseRequest || room.pausePendingSave) return reject(socket, 'pause-already-requested');
    if (!room.seats.every((s) => s.userId && hub.userHasSocket(room.roomId, s.userId))) {
      return reject(socket, 'opponent-not-connected');
    }
    const exported = exportAuthorityCheckpoint(room.session, { history: [] });
    if (!exported.ok) return reject(socket, exported.reason || 'unstable-lifecycle');
    if (!isResumableActiveCheckpoint(exported.checkpoint)) return reject(socket, 'not-resumable');
    const seat = room.seats.find((s) => s.userId === userId);
    room.pauseRequest = { userId, seat: seat.seat, name: seat.displayName || `Player ${seat.seat}` };
    sendToSeats(room, {
      type: 'pause.requested',
      roomId: room.roomId,
      byUserId: userId,
      bySeat: seat.seat,
      byName: room.pauseRequest.name
    });
    return { ok: true };
  }

  function respond(socket, room, userId, accept) {
    if (!room?.pauseRequest) return reject(socket, 'no-pause-request');
    if (!room.seats.some((s) => s.userId === userId)) return reject(socket, 'not-a-seat');
    if (room.pauseRequest.userId === userId) {
      if (accept) return reject(socket, 'requester-cannot-accept');
      clearRequest(room, 'request-cancelled');
      return { ok: true };
    }
    if (!accept) {
      clearRequest(room, 'declined');
      sendToSeats(room, { type: 'pause.declined', roomId: room.roomId, byUserId: userId });
      return { ok: true };
    }
    const saveId = crypto.randomBytes(8).toString('hex');
    const copy = signedCopy(room, saveId);
    if (!copy.ok) {
      clearRequest(room, copy.reason || 'save-failed');
      return reject(socket, copy.reason || 'save-failed');
    }
    room.pauseRequest = null;
    const pending = { token: copy.token, payload: copy.payload, saveId, acks: new Set(), timer: null };
    pending.timer = setTimeout(() => {
      if (room.pausePendingSave === pending) clearRequest(room, 'save-not-stored');
    }, STORE_ACK_TIMEOUT_MS);
    pending.timer.unref?.();
    room.pausePendingSave = pending;
    sendToSeats(room, {
      type: 'pause.store',
      roomId: room.roomId,
      saveId,
      token: copy.token,
      saved: summary(copy.payload)
    });
    return { ok: true };
  }

  function summary(payload) {
    const a = payload.checkpoint?.authority || {};
    return {
      roomId: payload.roomId,
      saveId: payload.saveId,
      discipline: payload.discipline,
      matchFormat: payload.matchFormat,
      players: payload.seats.map((s) => s.displayName || `Player ${s.seat}`),
      playerIds: payload.seats.map((s) => s.userId),
      wins: a.match?.wins || null,
      lifecycle: a.lifecycle || null,
      stateVersion: a.stateVersion ?? null,
      savedAt: payload.savedAt
    };
  }

  /** A player confirms that the signed copy is stored in their browser. */
  function stored(socket, room, userId, msg) {
    const pending = room?.pausePendingSave;
    if (!pending) return reject(socket, 'no-pending-save');
    if (!room.seats.some((s) => s.userId === userId)) return reject(socket, 'not-a-seat');
    if (msg.saveId !== pending.saveId) return reject(socket, 'stale-save');
    if (msg.ok === false) {
      sendToSeats(room, { type: 'pause.discard', roomId: room.roomId, saveId: pending.saveId });
      clearRequest(room, 'save-not-stored');
      return { ok: false };
    }
    pending.acks.add(userId);
    if (!seatedUsers(room).every((id) => pending.acks.has(id))) return { ok: true, waiting: true };

    clearTimeout(pending.timer);
    room.pausePendingSave = null;
    room.paused = true;
    room.savedPrivateMatch = true;
    room.savedMatchId = pending.saveId;
    room.pauseResumeUsers = new Set();
    room.seats.forEach((s) => { s.reconnectDeadline = null; });
    room.updatedAt = now();
    sendToSeats(room, {
      type: 'pause.saved',
      roomId: room.roomId,
      saveId: pending.saveId,
      token: pending.token,
      saved: summary(pending.payload),
      room: rooms.publicRoom(room)
    });
    hub.broadcast(room.roomId, { type: 'room.state', room: rooms.publicRoom(room) });
    return { ok: true };
  }

  function attachSession(room, checkpoint) {
    const restored = createSessionFromCheckpoint(checkpoint);
    if (!restored.ok) return restored;
    try {
      room.session?.dispose?.();
    } catch {
      /* isolate */
    }
    if (typeof room._mpUnsubscribe === 'function') {
      try { room._mpUnsubscribe(); } catch { /* isolate */ }
    }
    room._mpUnsubscribe = null;
    room._mpEventsBound = false;
    room.session = restored.session;
    room.matchSeed = checkpoint.authority?.matchSeed || room.matchSeed;
    room.status = 'playing';
    hub.bindSessionEvents(room);
    return { ok: true };
  }

  function resume(socket, userId, token) {
    const verified = verifySavedMatch(token);
    if (!verified.ok) return reject(socket, verified.reason, 'pause.resume.result');
    const payload = verified.payload;
    if (!savedMatchIncludesUser(payload, userId)) {
      return reject(socket, 'not-a-saved-player', 'pause.resume.result');
    }
    if (!isResumableActiveCheckpoint(payload.checkpoint)) {
      return reject(socket, 'not-resumable', 'pause.resume.result');
    }
    let room = rooms.get(payload.roomId);
    if (room && (room.forfeit || room.mode === 'public' || !isPrivateMatchLive(room))) {
      hub.send(socket, {
        type: 'pause.resume.result',
        ok: false,
        reason: 'saved-match-ended',
        roomId: payload.roomId
      });
      return { ok: false };
    }
    if (room && room.session && room.session.getSnapshot?.()?.sessionId !== payload.checkpoint.authority?.sessionId
      && !room.paused) {
      hub.send(socket, {
        type: 'pause.resume.result',
        ok: false,
        reason: 'saved-match-ended',
        roomId: payload.roomId
      });
      return { ok: false };
    }

    if (!room) {
      if (!resumeUploads.has(payload.roomId)) resumeUploads.set(payload.roomId, new Map());
      const uploads = resumeUploads.get(payload.roomId);
      uploads.set(userId, { payload, socket });
      const players = payload.seats.map((s) => s.userId).filter(Boolean);
      const ready = players.every((id) => uploads.has(id) && uploads.get(id).socket.readyState === 1);
      if (!ready) {
        hub.send(socket, { type: 'pause.resume.result', ok: true, waiting: true, roomId: payload.roomId });
        return { ok: true, waiting: true };
      }
      const best = players.map((id) => uploads.get(id).payload).reduce((a, b) => newer(a, b), null);
      const created = rooms.restorePrivateRoom(best);
      if (!created.ok) return reject(socket, created.reason, 'pause.resume.result');
      room = created.room;
      const attached = attachSession(room, best.checkpoint);
      if (!attached.ok) {
        rooms.removeRoom(room.roomId);
        return reject(socket, attached.reason || 'restore-failed', 'pause.resume.result');
      }
      room.savedPrivateMatch = true;
      room.savedMatchId = best.saveId;
      room.savedPayload = best;
      room.pauseResumeUsers = new Set(players);
      resumeUploads.delete(payload.roomId);
      for (const id of players) {
        const target = uploads.get(id).socket;
        hub.joinSavedRoom(target, room, id);
      }
      return { ok: true };
    }

    if (!room.seats.some((s) => s.userId === userId)) {
      return reject(socket, 'not-a-saved-player', 'pause.resume.result');
    }
    if (!room.paused && room.savedPrivateMatch) {
      // Match is already running again; just rejoin it.
      hub.joinSavedRoom(socket, room, userId);
      return { ok: true };
    }
    if (!room.paused) {
      // A live match that was not saved by agreement cannot be replaced by an old copy.
      return reject(socket, 'saved-match-ended', 'pause.resume.result');
    }
    room.savedPrivateMatch = true;
    room.savedMatchId = room.savedMatchId || payload.saveId;
    // While waiting for the other player, keep the newest uploaded position.
    if (room.savedPayload) {
      if (newer(payload, room.savedPayload) === payload && payload !== room.savedPayload) {
        const attached = attachSession(room, payload.checkpoint);
        if (attached.ok) room.savedPayload = payload;
      }
    } else {
      const currentVersion = Number(room.session?.getSnapshot?.()?.stateVersion) || 0;
      if (!room.session || versionOf(payload) > currentVersion) {
        const attached = attachSession(room, payload.checkpoint);
        if (attached.ok) room.savedPayload = payload;
      } else {
        room.savedPayload = payload;
      }
    }
    room.pauseResumeUsers = room.pauseResumeUsers || new Set();
    room.pauseResumeUsers.add(userId);
    hub.joinSavedRoom(socket, room, userId);
    return { ok: true };
  }

  /** Both saved players are connected to a paused room: continue play. */
  function maybeResume(room) {
    if (!room?.paused) return false;
    const players = seatedUsers(room);
    const joined = room.pauseResumeUsers || new Set();
    const ready = players.length === 2 && players.every(
      (id) => joined.has(id) && hub.userHasSocket(room.roomId, id)
    );
    if (!ready) {
      sendToSeats(room, {
        type: 'pause.waiting',
        roomId: room.roomId,
        waitingFor: players.filter((id) => !joined.has(id) || !hub.userHasSocket(room.roomId, id))
      });
      return false;
    }
    room.paused = false;
    room.pauseResumeUsers = new Set();
    room.updatedAt = now();
    hub.broadcast(room.roomId, {
      type: 'pause.resumed',
      roomId: room.roomId,
      room: rooms.publicRoom(room),
      snapshot: hub.snapshot(room),
      table: hub.table(room)
    });
    publishProgress(room);
    return true;
  }

  /** Keep each player's stored copy current after a saved match continues. */
  function publishProgress(room) {
    if (!room?.savedPrivateMatch || room.mode === 'public' || !room.session) return;
    if (room.forfeit || !isPrivateMatchLive(room)) {
      if (room.savedCleared) return;
      room.savedCleared = true;
      sendToSeats(room, { type: 'pause.cleared', roomId: room.roomId });
      return;
    }
    if (room.paused) return;
    const version = Number(room.session.getSnapshot?.()?.stateVersion) || 0;
    if (room.savedPublishedVersion === version) return;
    const copy = signedCopy(room);
    if (!copy.ok) return;
    room.savedPublishedVersion = version;
    room.savedPayload = copy.payload;
    sendToSeats(room, {
      type: 'pause.updated',
      roomId: room.roomId,
      token: copy.token,
      saved: summary(copy.payload)
    });
  }

  function cancelResume(userId, socket = null) {
    for (const [roomId, uploads] of resumeUploads) {
      const entry = uploads.get(userId);
      if (entry && (!socket || entry.socket === socket)) uploads.delete(userId);
      if (uploads.size === 0) resumeUploads.delete(roomId);
    }
    for (const room of rooms.listRooms()) {
      if (room.paused && room.pauseResumeUsers?.has(userId) && !hub.userHasSocket(room.roomId, userId)) {
        room.pauseResumeUsers.delete(userId);
      }
    }
  }

  function onSocketClosed(socket, userId) {
    cancelResume(userId, socket);
    for (const room of rooms.listRooms()) {
      if (room.paused && room.pauseResumeUsers?.has(userId)
        && room.seats.some((s) => s.userId === userId)
        && !hub.userHasSocket(room.roomId, userId)) {
        room.pauseResumeUsers.delete(userId);
      }
    }
  }

  function blocksPlay(room) {
    return Boolean(room && (room.paused || room.pauseRequest || room.pausePendingSave));
  }

  /** Paused matches and matches waiting on a save answer ignore forfeits from leaving. */
  function protectsFromForfeit(room) {
    return Boolean(room?.paused);
  }

  return {
    request,
    respond,
    stored,
    resume,
    maybeResume,
    publishProgress,
    clearRequest,
    onSocketClosed,
    cancelResume,
    blocksPlay,
    protectsFromForfeit,
    summary
  };
}
