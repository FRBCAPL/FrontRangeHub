/**
 * Play Pool private multiplayer service — Phase 8 Stages A–D foundation.
 * Does not modify FrontEnd local Play Pool path.
 */
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { createRoomStore } from './roomStore.js';
import {
  authFromHttpRequest,
  isSupabaseAuthConfigured,
  isVerifiedAuth,
  resolveAuthToken
} from './auth.js';
import { startRoomMatch } from './matchRuntime.js';
import { loadSessionApi, SESSION_MODULE_PATH } from './sessionImport.js';
import { createRoomHub } from './roomHub.js';
import { createPrivateRoomExpiry, readPrivateRoomExpiryConfig } from './privateRoomExpiry.js';
import {
  guestCredentialsAvailable,
  issueOrRenewGuestCredential
} from './guestCredentials.js';
import { leanSessionSnapshot, leanTableBalls } from './snapshotView.js';
import { createWsTicketStore } from './wsTickets.js';
import { isProduction } from './guestCredentials.js';

// Render / PaaS inject PORT; local default stays 3091.
const PORT = Number(process.env.PORT || process.env.PLAY_POOL_MP_PORT || 3091);
/** Sockets that miss one ping round are terminated, so a dead phone frees its seat. */
const HEARTBEAT_MS = 20000;

export function createPlayPoolMpService({ reconnectGraceMs, heartbeatMs = HEARTBEAT_MS, roomExpiry = true } = {}) {
  const rooms = createRoomStore();
  const hub = createRoomHub(rooms, { reconnectGraceMs });
  const expiry = createPrivateRoomExpiry({
    rooms,
    hub,
    config: readPrivateRoomExpiryConfig(process.env, reconnectGraceMs)
  });
  if (roomExpiry) expiry.start();
  const app = express();
  const trustProxy = String(process.env.PLAY_POOL_MP_TRUST_PROXY || '').trim();
  if (trustProxy) {
    const hops = Number(trustProxy);
    app.set('trust proxy', Number.isInteger(hops) && hops >= 0 ? hops : trustProxy);
  }
  const tickets = createWsTicketStore();
  app.use((req, res, next) => {
    const origin = req.headers.origin || '*';
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use(express.json({ limit: '32kb' }));

  app.get('/health', async (_req, res) => {
    let sessionOk = false;
    let sessionError = null;
    try {
      const api = await loadSessionApi();
      sessionOk = typeof api.createGameSession === 'function';
    } catch (err) {
      sessionError = err?.message || String(err);
    }
    const guestReady = guestCredentialsAvailable();
    const authReady = guestReady || !isProduction();
    const ready = authReady && (sessionOk || !isProduction());
    res.status(ready ? 200 : 503).json({
      ok: authReady && (sessionOk || !isProduction()),
      ready: authReady && (sessionOk || !isProduction()),
      service: 'play-pool-mp',
      phase: '8-stage-e',
      rooms: rooms.size(),
      supabaseAuth: isSupabaseAuthConfigured(),
      guestCredentials: guestReady,
      sessionModule: SESSION_MODULE_PATH,
      sessionImportOk: sessionOk,
      sessionError
    });
  });

  const guestIssueBuckets = new Map();
  function allowGuestIssue(req) {
    const key = String(req.ip || req.socket?.remoteAddress || 'unknown');
    const now = Date.now();
    const bucket = guestIssueBuckets.get(key);
    if (!bucket || now - bucket.at > 60_000) {
      if (guestIssueBuckets.size >= 5000) {
        for (const [entryKey, entry] of guestIssueBuckets) {
          if (now - entry.at > 60_000) guestIssueBuckets.delete(entryKey);
        }
        if (guestIssueBuckets.size >= 5000) {
          const oldest = guestIssueBuckets.keys().next().value;
          guestIssueBuckets.delete(oldest);
        }
      }
      guestIssueBuckets.delete(key);
      guestIssueBuckets.set(key, { at: now, count: 1 });
      return true;
    }
    bucket.count += 1;
    return bucket.count <= 30;
  }

  app.post('/auth/guest', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!allowGuestIssue(req)) {
      return res.status(429).json({ ok: false, reason: 'guest-issue-rate-limited' });
    }
    const header = req.headers.authorization || '';
    const presented = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const issued = issueOrRenewGuestCredential(presented);
    if (!issued.ok) return res.status(503).json(issued);
    const previous = presented.startsWith('guest:v1.') ? presented.split('.')[1] : null;
    res.json({
      ...issued,
      identityReplaced: Boolean(previous && previous !== issued.userId)
    });
  });

  app.post('/auth/ws-ticket', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const auth = await authFromHttpRequest(req);
    if (!auth.ok) return res.status(401).json({ ok: false, reason: auth.reason || 'unauthorized' });
    res.json(tickets.issue(auth));
  });

  app.post('/rooms', async (req, res) => {
    const auth = await authFromHttpRequest(req);
    if (!auth.ok) return res.status(401).json(auth);
    const discipline = req.body?.discipline || 'nineball';
    const matchFormat = req.body?.matchFormat || { type: 'single' };
    const mode = req.body?.mode === 'public' ? 'public' : 'private';
    if (mode === 'public' && !isVerifiedAuth(auth)) {
      return res.status(403).json({ ok: false, reason: 'sign-in-required' });
    }
    const displayName = req.body?.displayName || auth.displayName;
    const created = rooms.createRoom({
      discipline,
      matchFormat,
      hostUserId: auth.userId,
      hostDisplayName: displayName,
      allowSpectators: req.body?.allowSpectators === true,
      mode
    });
    if (!created.ok) return res.status(400).json(created);
    res.status(201).json(created);
  });

  app.post('/rooms/join', async (req, res) => {
    const auth = await authFromHttpRequest(req);
    if (!auth.ok) return res.status(401).json(auth);
    const joined = rooms.joinRoom({
      code: req.body?.code,
      inviteToken: req.body?.inviteToken,
      userId: auth.userId,
      displayName: req.body?.displayName || auth.displayName
    });
    if (!joined.ok) return res.status(400).json(joined);
    hub.broadcast(joined.room.roomId, {
      type: 'room.state',
      room: joined.room
    });
    res.json(joined);
  });

  app.post('/rooms/:roomId/ready', async (req, res) => {
    const auth = await authFromHttpRequest(req);
    if (!auth.ok) return res.status(401).json(auth);
    const ready = rooms.setReady({
      roomId: req.params.roomId,
      userId: auth.userId,
      ready: req.body?.ready !== false
    });
    if (!ready.ok) return res.status(400).json(ready);

    const room = rooms.get(req.params.roomId);
    // Both ready → coin flip phase (WS clients drive call/choose; then match starts).
    if (ready.bothReady && room && !room.session && room.status !== 'coin_flip') {
      room.status = 'coin_flip';
      room.coinFlip = null;
      room.matchSeed = `mp_${room.roomId}_${Date.now()}`;
      room.updatedAt = Date.now();
    }

    const publicRoom = rooms.publicRoom(room);
    hub.broadcast(req.params.roomId, {
      type: 'room.state',
      room: publicRoom
    });

    res.json({ ...ready, room: publicRoom, coinFlip: room?.status === 'coin_flip' });
  });

  // Public launcher feed — must be registered before /rooms/:roomId.
  app.get('/rooms/live', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, games: rooms.listWatchable() });
  });

  app.get('/rooms/:roomId', async (req, res) => {
    const room = rooms.get(req.params.roomId);
    if (!room) return res.status(404).json({ ok: false, reason: 'room-not-found' });
    // Room ids are public for watchable tables — only seats may see the join code.
    const auth = await authFromHttpRequest(req);
    const isSeat = auth.ok && room.seats.some((s) => s.userId === String(auth.userId));
    res.json({
      ok: true,
      room: isSeat ? rooms.publicRoom(room) : rooms.spectatorRoom(room),
      snapshot: leanSessionSnapshot(room.session),
      table: leanTableBalls(room.session)
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (socket.isAlive === false) {
        socket.terminate();
        continue;
      }
      socket.isAlive = false;
      try { socket.ping(); } catch { /* close handler cleans up */ }
    }
  }, heartbeatMs);
  heartbeat.unref?.();
  wss.on('close', () => {
    clearInterval(heartbeat);
    expiry.stop();
  });
  server.on('close', () => expiry.stop());

  wss.on('connection', (socket, req) => {
    socket.isAlive = true;
    socket.on('pong', () => { socket.isAlive = true; });
    const url = new URL(req.url || '/ws', 'http://localhost');
    const ticket = url.searchParams.get('ticket') || '';
    const legacyToken = url.searchParams.get('token') || '';
    let authed = false;
    let closed = false;
    /** Messages sent before async auth finishes (clients wait for hello, but be safe). */
    const pending = [];

    const handle = (msg) => {
      Promise.resolve(hub.handleMessage(socket, msg)).catch((err) => {
        socket.send(JSON.stringify({
          type: 'error',
          reason: 'handler-failed',
          errors: [err?.message || String(err)]
        }));
      });
    };

    socket.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        socket.send(JSON.stringify({ type: 'error', reason: 'invalid-json' }));
        return;
      }
      if (!authed) {
        if (pending.length < 20) pending.push(msg);
        return;
      }
      handle(msg);
    });

    socket.on('close', () => {
      closed = true;
      if (authed) hub.onClose(socket);
    });

    if (!ticket && legacyToken) {
      socket.send(JSON.stringify({
        type: 'error',
        reason: 'client-refresh-required',
        message: 'Refresh Play Pool to reconnect with the updated match server.'
      }));
      socket.close(1008, 'client-refresh-required');
      return;
    }

    void Promise.resolve(ticket ? tickets.consume(ticket) : { ok: false, reason: 'missing-connection-ticket' }).then((auth) => {
      if (closed) return;
      if (!auth.ok) {
        socket.send(JSON.stringify({ type: 'error', reason: auth.reason }));
        socket.close(1008, 'unauthorized');
        return;
      }
      hub.registerSocket(socket, auth);
      authed = true;
      socket.send(JSON.stringify({
        type: 'hello',
        service: 'play-pool-mp',
        phase: '8-stage-e',
        userId: auth.userId,
        mode: auth.mode,
        displayName: auth.displayName || null,
        verified: isVerifiedAuth(auth)
      }));
      for (const msg of pending.splice(0)) handle(msg);
    });
  });

  return { app, server, rooms, hub, wss, expiry };
}

const isMain = (() => {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(path.resolve(entry)).href;
  } catch {
    return false;
  }
})();

if (isMain) {
  if (isProduction() && !guestCredentialsAvailable()) {
    console.error('[play-pool-mp] production requires PLAY_POOL_MP_GUEST_SECRET with at least 32 characters');
    process.exit(1);
  }
  const graceEnv = Number(process.env.PLAY_POOL_MP_RECONNECT_GRACE_MS);
  const { server } = createPlayPoolMpService({
    reconnectGraceMs: Number.isFinite(graceEnv) && graceEnv > 0 ? graceEnv : undefined
  });
  server.listen(PORT, '0.0.0.0', () => {
    // eslint-disable-next-line no-console
    console.log(`[play-pool-mp] listening on :${PORT}`);
  });
}
