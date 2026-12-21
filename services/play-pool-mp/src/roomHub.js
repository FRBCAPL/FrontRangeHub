/**
 * WebSocket room channel — subscribe, broadcast, command proxy.
 */
import {
  dispatchHostNextGame,
  dispatchPlayerCommand,
  runBeginShotPhysics
} from './commandProxy.js';
import { leanSessionSnapshot, leanTableBalls } from './snapshotView.js';
import { startRoomMatch } from './matchRuntime.js';
import { sanitizeForSpectator } from './roomStore.js';
import { createChallengeTables } from './challengeTable.js';
import { createPrivateMatchPresence } from './privateMatchPresence.js';
import { createChat } from './chat.js';
import { createPrivateMatchPause } from './privateMatchPause.js';

function send(socket, msg) {
  if (!socket || socket.readyState !== 1) return;
  try {
    socket.send(JSON.stringify(msg));
  } catch {
    /* ignore */
  }
}

export function createRoomHub(rooms, { reconnectGraceMs } = {}) {
  /** @type {Map<string, Set<{ socket: import('ws').WebSocket, userId: string }>>} */
  const channels = new Map();
  /** @type {WeakMap<import('ws').WebSocket, { userId: string, roomId: string|null }>} */
  const meta = new WeakMap();

  function broadcast(roomId, message, exceptSocket = null) {
    const set = channels.get(roomId);
    if (!set) return;
    let spectatorMessage = null;
    for (const entry of set) {
      if (exceptSocket && entry.socket === exceptSocket) continue;
      if (entry.spectator && message?.room) {
        // Spectators must never see the join code, invite token or seat user ids.
        if (!spectatorMessage) {
          spectatorMessage = { ...message, room: sanitizeForSpectator(message.room) };
        }
        send(entry.socket, spectatorMessage);
        continue;
      }
      send(entry.socket, message);
    }
  }

  function countSpectators(roomId) {
    const set = channels.get(roomId);
    if (!set) return 0;
    let n = 0;
    for (const entry of set) if (entry.spectator) n += 1;
    return n;
  }

  function syncSpectatorCount(roomId) {
    rooms.setSpectatorCount?.(roomId, countSpectators(roomId));
  }

  function ensureChannel(roomId) {
    if (!channels.has(roomId)) channels.set(roomId, new Set());
    return channels.get(roomId);
  }

  function sendToUser(roomId, userId, message) {
    const set = channels.get(roomId);
    if (!set) return;
    for (const entry of set) {
      if (entry.userId === userId) send(entry.socket, message);
    }
  }

  function userHasSocket(roomId, userId) {
    const set = channels.get(roomId);
    if (!set) return false;
    for (const entry of set) {
      if (entry.userId === userId && entry.socket.readyState === 1) return true;
    }
    return false;
  }

  /** Flip a user's channel entries between seat and read-only spectator. */
  function setUserSpectator(roomId, userId, spectator) {
    const set = channels.get(roomId);
    if (!set) return;
    for (const entry of set) {
      if (entry.userId !== userId) continue;
      entry.spectator = Boolean(spectator);
      const info = meta.get(entry.socket);
      if (info) info.spectator = Boolean(spectator);
    }
    syncSpectatorCount(roomId);
  }

  function announceMatchStarted(room, breakerSeat, match = null) {
    bindSessionEvents(room);
    const startedSnap = leanSessionSnapshot(room.session);
    const startedTable = leanTableBalls(room.session);
    broadcast(room.roomId, {
      type: 'room.state',
      room: rooms.publicRoom(room),
      match: match
        ? {
          ok: true,
          lifecycle: match.lifecycle,
          stateVersion: match.stateVersion,
          sessionId: match.sessionId
        }
        : null,
      snapshot: startedSnap,
      table: startedTable
    });
    broadcast(room.roomId, {
      type: 'match.started',
      room: rooms.publicRoom(room),
      snapshot: startedSnap,
      table: startedTable,
      breakerSeat,
      coinFlip: room.coinFlip
        ? {
          call: room.coinFlip.call,
          land: room.coinFlip.land,
          winnerSeat: room.coinFlip.winnerSeat,
          breakerSeat
        }
        : null
    });
  }

  const challenge = createChallengeTables({
    rooms,
    hub: { broadcast, sendToUser, userHasSocket, setUserSpectator, announceMatchStarted }
  });

  const presence = createPrivateMatchPresence({
    rooms,
    hub: { broadcast, userHasSocket },
    ...(reconnectGraceMs != null ? { graceMs: reconnectGraceMs } : {})
  });

  const chat = createChat({ rooms, broadcast, send });

  /** Put a player who resumed a saved private match back into their seat. */
  function joinSavedRoom(socket, room, userId) {
    const info = meta.get(socket);
    const seat = room.seats.find((s) => s.userId === userId);
    if (!info || !seat) return;
    leaveChannel(socket);
    seat.connected = true;
    presence.onSeatReturned(room, userId);
    info.roomId = room.roomId;
    info.spectator = false;
    ensureChannel(room.roomId).add({ socket, userId });
    bindSessionEvents(room);
    send(socket, {
      type: 'room.joined',
      resumedSave: true,
      room: rooms.publicRoom(room),
      seat: seat.seat,
      snapshot: leanSessionSnapshot(room.session),
      table: leanTableBalls(room.session)
    });
    chat.sendTableHistory(socket, room);
    broadcast(room.roomId, { type: 'room.state', room: rooms.publicRoom(room) }, socket);
    pause.maybeResume(room);
  }

  const pause = createPrivateMatchPause({
    rooms,
    hub: {
      broadcast,
      send,
      sendToUser,
      userHasSocket,
      bindSessionEvents,
      joinSavedRoom,
      snapshot: (room) => leanSessionSnapshot(room.session),
      table: (room) => leanTableBalls(room.session)
    }
  });

  function sendPersonalChallengeState(socket, room, userId) {
    const personal = challenge.personalState(room, userId);
    if (personal) send(socket, { type: 'challenge.personal', ...personal });
  }

  function bindSessionEvents(room) {
    if (!room?.session || room._mpEventsBound) return;
    room._mpEventsBound = true;
    // High-frequency / redundant — clients already drive flight from shot.began.
    const boundSession = room.session;
    const skipTypes = new Set([
      'physics-stepped',
      'shot-began',
      'physical-shot-completed',
      'command-accepted',
      'shot-intent-recorded',
      'state-committed',
      'lifecycle-changed'
    ]);
    try {
      room._mpUnsubscribe = boundSession.subscribe((ev) => {
        if (rooms.get(room.roomId) !== room || room.session !== boundSession) return;
        const type = ev?.type || null;
        challenge.onSessionProgress(room);
        pause.publishProgress(room);
        if (type && skipTypes.has(type)) return;
        broadcast(room.roomId, {
          type: 'session.event',
          roomId: room.roomId,
          event: {
            type,
            seq: ev?.seq ?? null,
            payload: ev?.payload ?? null
          },
          snapshot: leanSessionSnapshot(room.session)
        });
      });
    } catch {
      room._mpEventsBound = false;
    }
  }

  /** @param {string|{ userId: string, mode?: string, displayName?: string }} auth */
  function registerSocket(socket, auth) {
    const a = typeof auth === 'string' ? { userId: auth, mode: 'dev' } : (auth || {});
    meta.set(socket, {
      userId: String(a.userId),
      roomId: null,
      auth: { mode: a.mode || 'dev', displayName: a.displayName || null, claimsAccount: Boolean(a.claimsAccount) }
    });
  }

  /** Called when HTTP ready starts a match so WS subscribers get session events. */
  function onMatchStarted(room) {
    if (!room) return;
    bindSessionEvents(room);
  }

  function leaveChannel(socket) {
    const info = meta.get(socket);
    if (!info?.roomId) return;
    const roomId = info.roomId;
    const set = channels.get(roomId);
    if (set) {
      for (const entry of [...set]) {
        if (entry.socket === socket) set.delete(entry);
      }
      if (set.size === 0) channels.delete(roomId);
    }
    const room = rooms.get(roomId);
    if (room) {
      let changed = false;
      if (info.spectator) {
        syncSpectatorCount(roomId);
        changed = true;
      } else {
        const seat = room.seats.find((s) => s.userId === info.userId);
        // Refresh race: a newer socket may already own this seat. Do not mark them away
        // or broadcast a stale "disconnected" while chat/game traffic is still live.
        if (seat && !userHasSocket(roomId, info.userId)) {
          seat.connected = false;
          changed = true;
        }
      }
      if (changed) {
        room.updatedAt = Date.now();
        broadcast(roomId, {
          type: 'room.state',
          room: rooms.publicRoom(room)
        });
      }
    }
    info.roomId = null;
    info.spectator = false;
  }

  /** Read-only channel join (host opted in with allowSpectators). */
  function watchRoom(socket, info, msg) {
    const room = rooms.get(msg.roomId);
    if (!room || !room.allowSpectators) {
      send(socket, { type: 'error', reason: 'watch-not-found' });
      return;
    }
    leaveChannel(socket);
    info.roomId = room.roomId;
    info.spectator = true;
    ensureChannel(room.roomId).add({ socket, userId: info.userId, spectator: true });
    bindSessionEvents(room);
    syncSpectatorCount(room.roomId);
    send(socket, {
      type: 'room.joined',
      room: rooms.spectatorRoom(room),
      seat: null,
      spectator: true,
      snapshot: leanSessionSnapshot(room.session),
      table: leanTableBalls(room.session)
    });
    challenge.onUserReturned(room, info.userId);
    sendPersonalChallengeState(socket, room, info.userId);
    chat.sendTableHistory(socket, room);
    broadcast(room.roomId, {
      type: 'room.state',
      room: rooms.publicRoom(room)
    }, socket);
  }

  /** Public challenge-table actions (line members are spectator sockets). */
  async function handleChallengeMessage(socket, info, msg) {
    const room = info.roomId ? rooms.get(info.roomId) : null;
    const reply = (result) => send(socket, {
      type: 'challenge.result',
      action: msg.type,
      ok: Boolean(result?.ok),
      reason: result?.reason || null
    });
    if (!room || room.mode !== 'public') {
      reply({ ok: false, reason: 'not-a-public-table' });
      return;
    }
    const displayName = String(msg.displayName || info.auth?.displayName || 'Player').slice(0, 40);
    if (msg.type === 'challenge.join_line' || msg.type === 'challenge.rejoin') {
      // The connection is already authenticated by its single-use ticket.
      // Signed guests may join and rejoin the line. Creating a public table
      // still requires a verified account (see POST /rooms).
      reply(msg.type === 'challenge.join_line'
        ? challenge.joinLine(room, { userId: info.userId, displayName })
        : challenge.rejoinLine(room, { userId: info.userId, displayName }));
      return;
    }
    if (msg.type === 'challenge.leave_line') {
      reply(challenge.leaveLine(room, info.userId));
      return;
    }
    if (msg.type === 'challenge.accept') {
      reply(await challenge.acceptCall(room, info.userId));
      return;
    }
    if (msg.type === 'challenge.leave_seat') {
      reply(challenge.leaveSeat(room, info.userId));
      return;
    }
    if (msg.type === 'challenge.start') {
      reply(challenge.confirmStart(room, info.userId));
      return;
    }
    reply({ ok: false, reason: 'unsupported-challenge-action' });
  }

  async function handleMessage(socket, msg) {
    const info = meta.get(socket);
    if (!info) {
      send(socket, { type: 'error', reason: 'unregistered-socket' });
      return;
    }

    if (msg?.type === 'ping') {
      send(socket, { type: 'pong', t: Date.now() });
      return;
    }

    if (msg?.type === 'room.watch') {
      watchRoom(socket, info, msg);
      return;
    }

    if (msg?.type === 'room.unwatch') {
      if (info.spectator) {
        const roomId = info.roomId;
        leaveChannel(socket);
        const room = roomId ? rooms.get(roomId) : null;
        if (room) challenge.onSocketClosed(room, info.userId);
      }
      return;
    }

    if (typeof msg?.type === 'string' && msg.type.startsWith('challenge.')) {
      await handleChallengeMessage(socket, info, msg);
      return;
    }

    // Watchers may chat — routed before the spectator read-only guard.
    if (chat.handle(socket, info, msg || {})) return;

    if (info.spectator && msg?.type !== 'room.subscribe') {
      send(socket, {
        type: msg?.type === 'command' ? 'command.result' : 'error',
        commandId: msg?.command?.commandId || msg?.commandId || null,
        ok: false,
        reason: 'spectator-read-only'
      });
      return;
    }

    if (msg?.type === 'room.subscribe') {
      const roomId = msg.roomId;
      const room = rooms.get(roomId);
      if (!room) {
        send(socket, { type: 'error', reason: 'room-not-found' });
        return;
      }
      const seat = room.seats.find((s) => s.userId === info.userId);
      if (!seat) {
        send(socket, { type: 'error', reason: 'not-a-seat' });
        return;
      }
      leaveChannel(socket);
      seat.connected = true;
      presence.onSeatReturned(room, info.userId);
      info.roomId = roomId;
      ensureChannel(roomId).add({ socket, userId: info.userId });
      bindSessionEvents(room);
      send(socket, {
        type: 'room.joined',
        room: rooms.publicRoom(room),
        seat: seat.seat,
        snapshot: leanSessionSnapshot(room.session),
        table: leanTableBalls(room.session)
      });
      challenge.onUserReturned(room, info.userId);
      chat.sendTableHistory(socket, room);
      broadcast(roomId, {
        type: 'room.state',
        room: rooms.publicRoom(room)
      }, socket);
      if (room.paused) {
        room.pauseResumeUsers = room.pauseResumeUsers || new Set();
        room.pauseResumeUsers.add(info.userId);
        if (!pause.maybeResume(room)) {
          send(socket, { type: 'pause.waiting', roomId, room: rooms.publicRoom(room) });
        }
      } else if (room.pauseRequest) {
        send(socket, {
          type: 'pause.requested',
          roomId,
          byUserId: room.pauseRequest.userId,
          bySeat: room.pauseRequest.seat,
          byName: room.pauseRequest.name
        });
      }
      return;
    }

    if (typeof msg?.type === 'string' && msg.type.startsWith('pause.')) {
      const room = info.roomId ? rooms.get(info.roomId) : null;
      if (msg.type === 'pause.resume') {
        await pause.resume(socket, info.userId, msg.token);
      } else if (msg.type === 'pause.request') {
        pause.request(socket, room, info.userId);
      } else if (msg.type === 'pause.respond') {
        pause.respond(socket, room, info.userId, msg.accept === true);
      } else if (msg.type === 'pause.resume_cancel') {
        pause.cancelResume(info.userId);
        if (room?.paused) leaveChannel(socket);
      } else if (msg.type === 'pause.stored') {
        pause.stored(socket, room, info.userId, msg);
      } else {
        send(socket, { type: 'pause.error', ok: false, reason: 'unsupported-pause-action' });
      }
      return;
    }

    // Deliberate "Leave online" during a live private match = forfeit.
    if (msg?.type === 'match.leave') {
      const room = info.roomId ? rooms.get(info.roomId) : null;
      const result = room ? presence.leave(room, info.userId) : { ok: false, reason: 'not-in-room' };
      if (room?.forfeit) pause.publishProgress(room);
      send(socket, { type: 'match.leave.result', ok: result.ok, reason: result.reason || null });
      return;
    }

    if (msg?.type === 'room.ready') {
      if (!info.roomId) {
        send(socket, { type: 'error', reason: 'not-in-room' });
        return;
      }
      if (rooms.get(info.roomId)?.mode === 'public') {
        send(socket, { type: 'error', reason: 'public-table-auto-start' });
        return;
      }
      const ready = rooms.setReady({
        roomId: info.roomId,
        userId: info.userId,
        ready: msg.ready !== false
      });
      if (!ready.ok) {
        send(socket, { type: 'error', ...ready });
        return;
      }
      const room = rooms.get(info.roomId);
      // Both ready → coin flip first (same UX as offline). Match starts after choose.
      if (ready.bothReady && room && !room.session && room.status !== 'coin_flip') {
        room.status = 'coin_flip';
        room.coinFlip = null;
        room.matchSeed = `mp_${room.roomId}_${Date.now()}`;
        room.updatedAt = Date.now();
      }
      broadcast(info.roomId, {
        type: 'room.state',
        room: rooms.publicRoom(room)
      });
      return;
    }

    if (msg?.type === 'coin_flip.call') {
      if (!info.roomId) {
        send(socket, { type: 'error', reason: 'not-in-room' });
        return;
      }
      const room = rooms.get(info.roomId);
      if (!room || room.status !== 'coin_flip') {
        send(socket, { type: 'error', reason: 'coin-flip-not-active' });
        return;
      }
      const seatInfo = room.seats.find((s) => s.userId === info.userId);
      if (!seatInfo || Number(seatInfo.seat) !== 1) {
        send(socket, { type: 'error', reason: 'seat1-calls-coin-flip' });
        return;
      }
      if (room.coinFlip?.land) {
        send(socket, { type: 'error', reason: 'coin-flip-already-called' });
        return;
      }
      const call = msg.call === 'tails' ? 'tails' : 'heads';
      const land = Math.random() < 0.5 ? 'heads' : 'tails';
      const winnerSeat = land === call ? 1 : 2;
      room.coinFlip = {
        call,
        land,
        winnerSeat,
        breakerSeat: null,
        calledBy: info.userId,
        at: Date.now()
      };
      room.updatedAt = Date.now();
      broadcast(info.roomId, {
        type: 'coin_flip.result',
        call,
        land,
        winnerSeat,
        room: rooms.publicRoom(room)
      });
      return;
    }

    if (msg?.type === 'coin_flip.choose') {
      if (!info.roomId) {
        send(socket, { type: 'error', reason: 'not-in-room' });
        return;
      }
      const room = rooms.get(info.roomId);
      if (!room || room.status !== 'coin_flip' || !room.coinFlip?.land) {
        send(socket, { type: 'error', reason: 'coin-flip-not-ready' });
        return;
      }
      const seatInfo = room.seats.find((s) => s.userId === info.userId);
      if (!seatInfo || Number(seatInfo.seat) !== Number(room.coinFlip.winnerSeat)) {
        send(socket, { type: 'error', reason: 'winner-chooses-breaker' });
        return;
      }
      if (room.session) {
        send(socket, { type: 'error', reason: 'match-already-started' });
        return;
      }
      const breakerSeat = Number(msg.breakerSeat) === 2 ? 2 : 1;
      room.coinFlip.breakerSeat = breakerSeat;
      const match = await startRoomMatch(room, { breakerSeat });
      if (!match.ok) {
        send(socket, {
          type: 'error',
          reason: match?.reason || 'match-start-failed',
          detail: match || null
        });
        return;
      }
      bindSessionEvents(room);
      const startedSnap = leanSessionSnapshot(room.session);
      const startedTable = leanTableBalls(room.session);
      broadcast(info.roomId, {
        type: 'room.state',
        room: rooms.publicRoom(room),
        match: {
          ok: true,
          lifecycle: match.lifecycle,
          stateVersion: match.stateVersion,
          sessionId: match.sessionId
        },
        snapshot: startedSnap,
        table: startedTable
      });
      broadcast(info.roomId, {
        type: 'match.started',
        room: rooms.publicRoom(room),
        snapshot: startedSnap,
        table: startedTable,
        breakerSeat,
        coinFlip: {
          call: room.coinFlip.call,
          land: room.coinFlip.land,
          winnerSeat: room.coinFlip.winnerSeat,
          breakerSeat
        }
      });
      return;
    }

    // Presentation-only aim preview (not authority). Relayed to the other seat.
    if (msg?.type === 'aim.update') {
      if (!info.roomId) return;
      const room = rooms.get(info.roomId);
      const seatInfo = room?.seats?.find((s) => s.userId === info.userId);
      broadcast(info.roomId, {
        type: 'aim.update',
        byUserId: info.userId,
        seat: seatInfo?.seat ?? null,
        angle: typeof msg.angle === 'number' ? msg.angle : null,
        aimLocked: Boolean(msg.aimLocked),
        power: typeof msg.power === 'number' ? msg.power : null,
        english: typeof msg.english === 'number' ? msg.english : null,
        englishDirection: typeof msg.englishDirection === 'number' ? msg.englishDirection : null,
        showAimLine: msg.showAimLine !== false,
        calledBall: msg.calledBall == null ? null : Number(msg.calledBall),
        calledPocket: msg.calledPocket ?? null,
        callCleared: Boolean(msg.callCleared),
        isPushOut: Boolean(msg.isPushOut)
      }, socket);
      return;
    }

    // Presentation-only: shooter declared push-out before the stroke.
    if (msg?.type === 'push_out.declare') {
      if (!info.roomId) return;
      const room = rooms.get(info.roomId);
      const seatInfo = room?.seats?.find((s) => s.userId === info.userId);
      broadcast(info.roomId, {
        type: 'push_out.declare',
        byUserId: info.userId,
        seat: seatInfo?.seat ?? null,
        active: msg.active !== false
      }, socket);
      return;
    }

    // Race / best-of: advance to the next rack (host START_NEXT_GAME).
    if (msg?.type === 'match.next_game') {
      if (!info.roomId) {
        send(socket, { type: 'error', reason: 'not-in-room' });
        return;
      }
      const room = rooms.get(info.roomId);
      if (!room || room.status !== 'playing' || !room.session || pause.blocksPlay(room)) {
        send(socket, {
          type: 'command.result',
          commandId: msg.commandId || null,
          ok: false,
          reason: 'next-game-not-available'
        });
        return;
      }
      const seatInfo = room.seats.find((s) => s.userId === info.userId);
      if (!seatInfo) {
        send(socket, {
          type: 'command.result',
          commandId: msg.commandId || null,
          ok: false,
          reason: 'not-a-seat'
        });
        return;
      }
      // Breaker selection belongs to the session and its configured break rule.
      const result = await dispatchHostNextGame(room);
      send(socket, {
        type: 'command.result',
        commandId: msg.commandId || null,
        ok: result.ok,
        reason: result.reason || null,
        errors: result.errors || null,
        already: Boolean(result.already),
        snapshot: result.snapshot || null,
        table: result.table || null
      });
      if (result.ok && !result.already) {
        // Both seats need the new rack (requester also gets it on command.result).
        broadcast(info.roomId, {
          type: 'session.update',
          snapshot: result.snapshot,
          table: result.table,
          byUserId: info.userId,
          commandType: 'START_NEXT_GAME',
          nextGame: true
        });
      }
      return;
    }

    // Post-match rematch votes — each seat answers only for itself.
    if (msg?.type === 'rematch.vote') {
      if (!info.roomId) {
        send(socket, { type: 'error', reason: 'not-in-room' });
        return;
      }
      const room = rooms.get(info.roomId);
      if (room?.mode === 'public') {
        send(socket, { type: 'error', reason: 'public-table-rotates' });
        return;
      }
      if (!room || room.status !== 'playing' || !room.session) {
        send(socket, { type: 'error', reason: 'rematch-not-available' });
        return;
      }
      const life = typeof room.session.getLifecycle === 'function'
        ? room.session.getLifecycle()
        : room.session.getSnapshot?.()?.lifecycle;
      if (life !== 'game_complete' && life !== 'match_complete') {
        send(socket, { type: 'error', reason: 'match-not-finished' });
        return;
      }
      const seatInfo = room.seats.find((s) => s.userId === info.userId);
      if (!seatInfo) {
        send(socket, { type: 'error', reason: 'not-a-seat' });
        return;
      }
      const seat = Number(seatInfo.seat) === 2 ? 2 : 1;
      if (!room.rematchVotes) {
        room.rematchVotes = { 1: null, 2: null };
      }
      if (room.rematchVotes[seat] !== null && room.rematchVotes[seat] !== undefined) {
        send(socket, { type: 'error', reason: 'already-voted' });
        return;
      }
      room.rematchVotes[seat] = msg.yes !== false;
      room.updatedAt = Date.now();
      broadcast(info.roomId, {
        type: 'rematch.votes',
        votes: { ...room.rematchVotes },
        room: rooms.publicRoom(room)
      });

      const v = room.rematchVotes;
      if (v[1] === false || v[2] === false) {
        room.rematchVotes = null;
        broadcast(info.roomId, {
          type: 'rematch.declined',
          votes: { 1: v[1], 2: v[2] },
          room: rooms.publicRoom(room)
        });
        return;
      }
      if (v[1] === true && v[2] === true) {
        try {
          room.session?.dispose?.();
        } catch {
          /* isolate */
        }
        room.session = null;
        room._mpEventsBound = false;
        room.coinFlip = null;
        room.rematchVotes = null;
        if (room.savedPrivateMatch) {
          room.savedPrivateMatch = false;
          room.savedCleared = true;
          for (const s of room.seats) {
            if (s.userId) sendToUser(info.roomId, s.userId, { type: 'pause.cleared', roomId: info.roomId });
          }
        }
        room.matchSeed = `mp_${room.roomId}_${Date.now()}`;
        // Keep seats ready so coin_flip.choose → startRoomMatch still works.
        room.seats.forEach((s) => {
          if (s.userId) s.ready = true;
        });
        room.status = 'coin_flip';
        room.updatedAt = Date.now();
        broadcast(info.roomId, {
          type: 'rematch.accepted',
          room: rooms.publicRoom(room)
        });
        broadcast(info.roomId, {
          type: 'room.state',
          room: rooms.publicRoom(room),
          snapshot: null,
          table: null,
          rematch: true
        });
      }
      return;
    }

    if (msg?.type === 'command') {
      if (!info.roomId) {
        send(socket, { type: 'error', reason: 'not-in-room' });
        return;
      }
      const room = rooms.get(info.roomId);
      if (pause.blocksPlay(room)) {
        send(socket, {
          type: 'command.result',
          commandId: msg.command?.commandId || null,
          ok: false,
          reason: room.paused ? 'match-paused' : 'pause-request-pending'
        });
        return;
      }
      const result = await dispatchPlayerCommand(room, info.userId, msg.command || {});
      // BEGIN_SHOT: broadcast shot.began first so the other seat can start flight
      // in the same tick as the shooter (command.result used to lead by one RTT).
      if (result.ok && result.shotBegan) {
        broadcast(info.roomId, {
          type: 'shot.began',
          byUserId: info.userId,
          shotId: result.shotBegan.shotId,
          strike: result.shotBegan.strike,
          tableBefore: result.shotBegan.tableBefore,
          snapshot: result.shotBegan.snapshot
        });
      }
      // Reply before physics so the shooter never hits command-timeout on a long rack.
      send(socket, {
        type: 'command.result',
        commandId: msg.command?.commandId || null,
        ok: result.ok,
        reason: result.reason || null,
        errors: result.errors || null,
        physicsError: null,
        dispatch: result.dispatch
          ? {
            ok: result.dispatch.ok,
            reason: result.dispatch.reason || null,
            stateVersion: result.dispatch.stateVersion ?? null
          }
          : null,
        snapshot: result.snapshot || null,
        table: result.needsPhysics ? null : (result.table || null),
        shotBegan: result.shotBegan || null,
        shotSettled: null
      });
      if (result.ok && result.shotBegan) {
        const settled = await runBeginShotPhysics(room, result.shotBegan);
        if (rooms.get(info.roomId) !== room) return;
        broadcast(info.roomId, {
          type: 'shot.settled',
          byUserId: info.userId,
          shotId: settled.shotId || result.shotBegan.shotId,
          snapshot: settled.snapshot,
          table: settled.table,
          physicsError: settled.physicsError || null,
          physicsOk: settled.physicsOk,
          recovered: Boolean(settled.recovered),
          recoveryError: settled.recoveryError || null,
          failureKind: settled.failureKind || null,
          terminated: Boolean(settled.terminated),
          lifecycle: settled.lifecycle || settled.snapshot?.lifecycle || null,
          stateVersion: settled.stateVersion ?? settled.snapshot?.stateVersion ?? null,
          room: settled.terminated ? rooms.publicRoom(room) : undefined
        });
        if (settled.terminated) {
          broadcast(info.roomId, {
            type: 'match.terminated',
            roomId: info.roomId,
            reason: settled.failureKind || 'physics-failed',
            winnerSeat: null,
            room: rooms.publicRoom(room)
          });
        }
        pause.publishProgress(room);
      } else if (result.ok) {
        // Include the actor — decision clears / shooter changes must land on both seats.
        broadcast(info.roomId, {
          type: 'session.update',
          snapshot: result.snapshot,
          table: result.table,
          byUserId: info.userId,
          commandType: msg.command?.type || null
        });
      }
      return;
    }

    send(socket, {
      type: 'error',
      reason: 'unsupported-message',
      received: msg?.type || null
    });
  }

  /** Remove an expired private room and release its session, channel and timers. */
  function releaseRoom(roomId, reason = 'expired') {
    const room = rooms.get(roomId);
    if (!room) return { ok: false, reason: 'room-not-found' };
    broadcast(roomId, { type: 'room.closed', roomId, reason });
    presence.clearRoomTimers(roomId);
    try {
      if (typeof room._mpUnsubscribe === 'function') room._mpUnsubscribe();
    } catch {
      /* isolate */
    }
    room._mpUnsubscribe = null;
    try {
      room.session?.dispose?.();
    } catch {
      /* isolate */
    }
    room.session = null;
    room._mpEventsBound = false;
    room.chatLog = [];
    const set = channels.get(roomId);
    if (set) {
      for (const entry of set) {
        const info = meta.get(entry.socket);
        if (info?.roomId === roomId) {
          info.roomId = null;
          info.spectator = false;
        }
      }
      set.clear();
      channels.delete(roomId);
    }
    rooms.removeRoom(roomId);
    return { ok: true, reason };
  }

  function onClose(socket) {
    const info = meta.get(socket);
    const roomId = info?.roomId || null;
    const userId = info?.userId || null;
    const wasSpectator = Boolean(info?.spectator);
    chat.leaveLobby(socket);
    leaveChannel(socket);
    pause.onSocketClosed(socket, userId);
    const room = roomId ? rooms.get(roomId) : null;
    if (room && userId) {
      challenge.onSocketClosed(room, userId);
      if (!wasSpectator) presence.onSeatSocketClosed(room, userId);
      if (!wasSpectator && (room.pauseRequest || room.pausePendingSave)
        && room.seats.some((s) => s.userId === userId)
        && !userHasSocket(room.roomId, userId)) {
        if (room.pausePendingSave) {
          for (const id of room.seats.map((s) => s.userId).filter(Boolean)) {
            sendToUser(room.roomId, id, {
              type: 'pause.discard',
              roomId: room.roomId,
              saveId: room.pausePendingSave.saveId
            });
          }
        }
        pause.clearRequest(room, 'player-disconnected');
      }
      pause.publishProgress(room);
    }
  }

  return {
    registerSocket,
    handleMessage,
    onClose,
    onMatchStarted,
    broadcast,
    releaseRoom,
    userHasSocket,
    channelCount: () => channels.size
  };
}
