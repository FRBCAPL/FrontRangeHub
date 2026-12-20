/**
 * Public challenge table permissions.
 *
 * Authenticated guests may watch, join the line, accept call-ups, play, win and
 * remain as the defending player, and rejoin the line after losing.
 * Creating a public table in production still requires a verified account.
 * Ticket authentication, signed guest credentials, chat permissions, seat
 * authorization, reconnection, and queue limits remain in force.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import WebSocket from 'ws';
import { createPlayPoolMpService } from '../src/server.js';
import { issueGuestCredential } from '../src/guestCredentials.js';
import { RESULT_PAUSE_MS } from '../src/challengeTable.js';

const SECRET = 'test-guest-secret-with-at-least-32-characters';
const REGISTERED_TOKEN = 'sb:registered-test-token';
const KEYS = [
  'NODE_ENV',
  'PLAY_POOL_MP_GUEST_SECRET',
  'PLAY_POOL_MP_ALLOW_DEV_AUTH',
  'PLAY_POOL_MP_PUBLIC_ALLOW_DEV',
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY'
];
const saved = {};
let supabaseServer;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

beforeEach(async () => {
  for (const key of KEYS) saved[key] = process.env[key];
  process.env.NODE_ENV = 'production';
  process.env.PLAY_POOL_MP_GUEST_SECRET = SECRET;
  process.env.PLAY_POOL_MP_ALLOW_DEV_AUTH = '0';
  process.env.PLAY_POOL_MP_PUBLIC_ALLOW_DEV = '0';
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.VITE_SUPABASE_ANON_KEY;

  supabaseServer = http.createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url === '/auth/v1/user' && req.headers.authorization === 'Bearer registered-test-token') {
      res.end(JSON.stringify({
        id: 'registered-host',
        email: 'host@example.test',
        user_metadata: { display_name: 'Host' }
      }));
      return;
    }
    res.statusCode = 401;
    res.end(JSON.stringify({ message: 'invalid' }));
  });
  await new Promise((resolve) => supabaseServer.listen(0, '127.0.0.1', resolve));
  process.env.SUPABASE_URL = `http://127.0.0.1:${supabaseServer.address().port}`;
  process.env.SUPABASE_ANON_KEY = 'test-anon-key';
});

afterEach(async () => {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
  await new Promise((resolve) => supabaseServer.close(resolve));
});

async function listen() {
  const service = createPlayPoolMpService({ roomExpiry: false });
  await new Promise((resolve) => service.server.listen(0, '127.0.0.1', resolve));
  const port = service.server.address().port;
  return { service, port, base: `http://127.0.0.1:${port}` };
}

async function stop(service) {
  service.expiry.stop();
  for (const socket of service.wss.clients) socket.terminate();
  service.wss.close();
  await new Promise((resolve) => service.server.close(resolve));
}

async function issueGuest(base) {
  const res = await fetch(`${base}/auth/guest`, { method: 'POST' });
  assert.equal(res.status, 200);
  return res.json();
}

function ticketFor(base, credential) {
  return fetch(`${base}/auth/ws-ticket`, {
    method: 'POST',
    headers: credential ? { authorization: `Bearer ${credential}` } : {}
  });
}

function openSocket(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const messages = [];
    const waiters = [];
    socket.on('message', (raw) => {
      messages.push(JSON.parse(String(raw)));
      for (const check of [...waiters]) check();
    });
    socket.on('error', reject);
    resolve({
      socket,
      messages,
      send(msg) {
        socket.send(JSON.stringify(msg));
      },
      waitFor(predicate, timeoutMs = 5000) {
        const found = messages.find(predicate);
        if (found) return Promise.resolve(found);
        return new Promise((resolveWait, rejectWait) => {
          const check = () => {
            const match = messages.find(predicate);
            if (!match) return;
            clearTimeout(timer);
            waiters.splice(waiters.indexOf(check), 1);
            resolveWait(match);
          };
          const timer = setTimeout(() => {
            const index = waiters.indexOf(check);
            if (index >= 0) waiters.splice(index, 1);
            rejectWait(new Error(`timed out; received ${messages.map((m) => `${m.type}${m.action ? `/${m.action}` : ''}${m.reason ? `:${m.reason}` : ''}`).join(', ')}`));
          }, timeoutMs);
          waiters.push(check);
        });
      },
      close() {
        socket.close();
      }
    });
  });
}

async function connect(port, base, credential) {
  const ticketRes = await ticketFor(base, credential);
  assert.equal(ticketRes.status, 200);
  const { ticket } = await ticketRes.json();
  const client = await openSocket(`ws://127.0.0.1:${port}/ws?ticket=${encodeURIComponent(ticket)}`);
  client.hello = await client.waitFor((msg) => msg.type === 'hello');
  client.ticket = ticket;
  return client;
}

function createRoom(base, credential, mode) {
  return fetch(`${base}/rooms`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${credential}` },
    body: JSON.stringify({ discipline: 'nineball', mode, displayName: 'Host' })
  });
}

async function hostedTable(service, port, base) {
  const created = await createRoom(base, REGISTERED_TOKEN, 'public');
  assert.equal(created.status, 201);
  const body = await created.json();
  const room = service.rooms.get(body.room.roomId);
  const host = await connect(port, base, REGISTERED_TOKEN);
  host.send({ type: 'room.subscribe', roomId: room.roomId });
  await host.waitFor((msg) => msg.type === 'room.joined' && msg.seat === 1);
  return { room, host };
}

async function seatGuest(port, base, room, displayName = 'Guest') {
  const guest = await issueGuest(base);
  const client = await connect(port, base, guest.credential);
  client.send({ type: 'room.watch', roomId: room.roomId });
  await client.waitFor((msg) => msg.type === 'room.joined' && msg.spectator === true);
  client.send({ type: 'challenge.join_line', displayName });
  const joined = await client.waitFor((msg) => msg.type === 'challenge.result' && msg.action === 'challenge.join_line');
  assert.equal(joined.ok, true, joined.reason);
  await client.waitFor((msg) => msg.type === 'challenge.called');
  client.send({ type: 'challenge.accept' });
  const accepted = await client.waitFor((msg) => msg.type === 'challenge.result' && msg.action === 'challenge.accept');
  assert.equal(accepted.ok, true, accepted.reason);
  await client.waitFor((msg) => msg.type === 'room.joined' && msg.spectator === false && msg.seat === 2);
  return { guest, client };
}

async function completeMatch(room, winnerSeat, matchId, watcher) {
  let listener = null;
  const snapshot = { sessionId: matchId, match: { complete: true, winner: winnerSeat, matchId } };
  try {
    room.session?.dispose?.();
  } catch {
    /* isolate */
  }
  room.session = {
    getSnapshot: () => snapshot,
    subscribe(fn) {
      listener = fn;
      return () => {};
    },
    dispose() {}
  };
  room.status = 'playing';
  room._mpEventsBound = false;
  watcher.send({ type: 'room.watch', roomId: room.roomId });
  await watcher.waitFor((msg) => msg.type === 'room.joined' && msg.room?.roomId === room.roomId && msg.spectator === true);
  assert.equal(typeof listener, 'function');
  listener({ type: 'match-finished' });
  await sleep(RESULT_PAUSE_MS + 200);
}

describe('public challenge table guest participation', () => {
  it('lets a signed guest view, watch, join the line, accept the call-up, and play', async () => {
    const { service, port, base } = await listen();
    const clients = [];
    try {
      const { room, host } = await hostedTable(service, port, base);
      clients.push(host);
      assert.equal(host.hello.verified, true);

      const live = await (await fetch(`${base}/rooms/live`)).json();
      assert.ok(live.games.some((game) => game.roomId === room.roomId && game.mode === 'public'));

      const guest = await issueGuest(base);
      const client = await connect(port, base, guest.credential);
      clients.push(client);
      assert.equal(client.hello.userId, guest.userId);
      assert.equal(client.hello.verified, false);

      client.send({ type: 'room.watch', roomId: room.roomId });
      const watched = await client.waitFor((msg) => msg.type === 'room.joined' && msg.spectator === true);
      assert.equal(watched.room.roomId, room.roomId);

      client.send({
        type: 'command',
        commandId: 'spectator-command',
        command: { commandId: 'spectator-command', type: 'SET_CALL', expectedStateVersion: 0, payload: { call: null } }
      });
      const readOnly = await client.waitFor((msg) => msg.type === 'command.result' && msg.commandId === 'spectator-command');
      assert.equal(readOnly.ok, false);
      assert.equal(readOnly.reason, 'spectator-read-only');

      client.send({ type: 'challenge.join_line', displayName: 'Guest' });
      const joined = await client.waitFor((msg) => msg.type === 'challenge.result' && msg.action === 'challenge.join_line');
      assert.equal(joined.ok, true, joined.reason);
      await client.waitFor((msg) => msg.type === 'challenge.called');

      client.send({ type: 'challenge.accept' });
      const accepted = await client.waitFor((msg) => msg.type === 'challenge.result' && msg.action === 'challenge.accept');
      assert.equal(accepted.ok, true, accepted.reason);
      await client.waitFor((msg) => msg.type === 'room.joined' && msg.spectator === false && msg.seat === 2);
      assert.equal(room.seats[1].userId, guest.userId);

      host.send({ type: 'challenge.start' });
      const started = await host.waitFor((msg) => msg.type === 'challenge.result' && msg.action === 'challenge.start');
      assert.equal(started.ok, true, started.reason);
      await client.waitFor((msg) => msg.type === 'match.started');
      assert.ok(room.session);

      client.send({
        type: 'command',
        commandId: 'guest-call',
        command: {
          commandId: 'guest-call',
          type: 'SET_CALL',
          expectedStateVersion: room.session.getSnapshot().stateVersion,
          payload: { call: null }
        }
      });
      const command = await client.waitFor((msg) => msg.type === 'command.result' && msg.commandId === 'guest-call');
      assert.equal(command.ok, true, command.reason);

      client.send({ type: 'command', commandId: 'guest-recovery', command: { commandId: 'guest-recovery', type: 'RECOVER_SIMULATION', expectedStateVersion: 0, payload: {} } });
      const recovery = await client.waitFor((msg) => msg.type === 'command.result' && msg.commandId === 'guest-recovery');
      assert.equal(recovery.ok, false);
      assert.equal(recovery.reason, 'command-not-allowed');
    } finally {
      for (const client of clients) client.close();
      await stop(service);
    }
  });

  it('keeps public-table creation limited to verified accounts in production', async () => {
    const { service, port, base } = await listen();
    try {
      process.env.PLAY_POOL_MP_PUBLIC_ALLOW_DEV = '1';
      const guest = await issueGuest(base);
      const denied = await createRoom(base, guest.credential, 'public');
      assert.equal(denied.status, 403);
      assert.equal((await denied.json()).reason, 'sign-in-required');

      const privateRoom = await createRoom(base, guest.credential, 'private');
      assert.equal(privateRoom.status, 201);

      const allowed = await createRoom(base, REGISTERED_TOKEN, 'public');
      assert.equal(allowed.status, 201);
      assert.equal((await allowed.json()).room.seats[0].userId, 'sb_registered-host');

      const invalidAccount = await createRoom(base, 'sb:invalid-test-token', 'public');
      assert.equal(invalidAccount.status, 401);
      assert.equal(service.rooms.size(), 2);
      void port;
    } finally {
      await stop(service);
    }
  });

  it('keeps a winning guest seated as defender, distinct from the original creator', async () => {
    const { service, port, base } = await listen();
    const clients = [];
    try {
      const { room, host } = await hostedTable(service, port, base);
      clients.push(host);
      const creatorId = room.seats[0].userId;
      const { guest, client } = await seatGuest(port, base, room);
      clients.push(client);
      host.send({ type: 'challenge.start' });
      await client.waitFor((msg) => msg.type === 'match.started');

      const observer = await issueGuest(base);
      const watcher = await connect(port, base, observer.credential);
      clients.push(watcher);
      await completeMatch(room, 2, 'guest-win', watcher);

      assert.equal(room.seats[1].userId, guest.userId);
      assert.equal(room.seats[0].userId, null);
      assert.equal(room.streak?.userId, guest.userId);
      assert.equal(room.challengerSeat, 1);
      assert.notEqual(guest.userId, creatorId);
      assert.ok(service.rooms.get(room.roomId));

      const next = await issueGuest(base);
      const challenger = await connect(port, base, next.credential);
      clients.push(challenger);
      challenger.send({ type: 'room.watch', roomId: room.roomId });
      await challenger.waitFor((msg) => msg.type === 'room.joined' && msg.spectator === true);
      challenger.send({ type: 'challenge.join_line', displayName: 'Next guest' });
      await challenger.waitFor((msg) => msg.type === 'challenge.called');
      challenger.send({ type: 'challenge.accept' });
      await challenger.waitFor((msg) => msg.type === 'room.joined' && msg.seat === 1 && msg.spectator === false);

      assert.equal(room.pendingStart?.holderSeat, 2);
      challenger.send({ type: 'challenge.start' });
      const deniedStart = await challenger.waitFor((msg) => msg.type === 'challenge.result' && msg.action === 'challenge.start');
      assert.equal(deniedStart.ok, false);
      assert.equal(deniedStart.reason, 'not-your-start');

      client.send({ type: 'challenge.start' });
      const confirmed = await client.waitFor((msg) => msg.type === 'challenge.result' && msg.action === 'challenge.start');
      assert.equal(confirmed.ok, true, confirmed.reason);
      await client.waitFor((msg) => msg.type === 'match.started');
      assert.equal(room.seats[1].userId, guest.userId);
    } finally {
      for (const client of clients) client.close();
      await stop(service);
    }
  });

  it('lets a guest who loses rejoin the line and rejects an expired rejoin offer', async () => {
    const { service, port, base } = await listen();
    const clients = [];
    try {
      const { room, host } = await hostedTable(service, port, base);
      clients.push(host);
      const { guest, client } = await seatGuest(port, base, room);
      clients.push(client);
      host.send({ type: 'challenge.start' });
      await client.waitFor((msg) => msg.type === 'match.started');

      const observer = await issueGuest(base);
      const watcher = await connect(port, base, observer.credential);
      clients.push(watcher);
      await completeMatch(room, 1, 'guest-loss', watcher);
      await client.waitFor((msg) => msg.type === 'challenge.rejoin_offer');
      assert.equal(room.seats[1].userId, null);
      assert.equal(room.seats[0].userId, 'sb_registered-host');

      client.send({ type: 'challenge.rejoin', displayName: 'Guest' });
      const rejoined = await client.waitFor((msg) => msg.type === 'challenge.result' && msg.action === 'challenge.rejoin');
      assert.equal(rejoined.ok, true, rejoined.reason);
      assert.ok(room.queue.some((entry) => entry.userId === guest.userId) || room.callUp?.userId === guest.userId);

      client.send({ type: 'challenge.leave_line' });
      await client.waitFor((msg) => msg.type === 'challenge.result' && msg.action === 'challenge.leave_line');
      room.rejoinOffers = { [guest.userId]: { displayName: 'Guest', deadline: Date.now() - 1000 } };
      const resultsBefore = client.messages.filter((msg) => msg.type === 'challenge.result' && msg.action === 'challenge.rejoin').length;
      client.send({ type: 'challenge.rejoin', displayName: 'Guest' });
      await client.waitFor(() => client.messages.filter((msg) => msg.type === 'challenge.result' && msg.action === 'challenge.rejoin').length > resultsBefore);
      const expired = client.messages.filter((msg) => msg.type === 'challenge.result' && msg.action === 'challenge.rejoin').at(-1);
      assert.equal(expired.ok, false);
      assert.equal(expired.reason, 'rejoin-expired');
    } finally {
      for (const client of clients) client.close();
      await stop(service);
    }
  });

  it('restores a guest seat and line place after reconnecting with the same signed identity', async () => {
    const { service, port, base } = await listen();
    const clients = [];
    try {
      const { room, host } = await hostedTable(service, port, base);
      clients.push(host);
      const { guest, client } = await seatGuest(port, base, room);
      clients.push(client);

      const renewedRes = await fetch(`${base}/auth/guest`, {
        method: 'POST',
        headers: { authorization: `Bearer ${guest.credential}` }
      });
      const renewed = await renewedRes.json();
      assert.equal(renewed.userId, guest.userId);

      client.close();
      await sleep(100);
      const returned = await connect(port, base, renewed.credential);
      clients.push(returned);
      assert.equal(returned.hello.userId, guest.userId);
      returned.send({ type: 'room.subscribe', roomId: room.roomId });
      const seat = await returned.waitFor((msg) => msg.type === 'room.joined');
      assert.equal(seat.seat, 2);

      const waiting = await issueGuest(base);
      const inLine = await connect(port, base, waiting.credential);
      clients.push(inLine);
      inLine.send({ type: 'room.watch', roomId: room.roomId });
      await inLine.waitFor((msg) => msg.type === 'room.joined' && msg.spectator === true);
      inLine.send({ type: 'challenge.join_line', displayName: 'Waiting guest' });
      await inLine.waitFor((msg) => msg.type === 'challenge.ticket' && msg.ticket);
      assert.ok(room.queue.some((entry) => entry.userId === waiting.userId));

      inLine.close();
      await sleep(100);
      const lineReturned = await connect(port, base, waiting.credential);
      clients.push(lineReturned);
      lineReturned.send({ type: 'room.watch', roomId: room.roomId });
      const personal = await lineReturned.waitFor((msg) => msg.type === 'challenge.personal');
      assert.ok(personal.ticket);
      assert.ok(room.queue.some((entry) => entry.userId === waiting.userId));
    } finally {
      for (const client of clients) client.close();
      await stop(service);
    }
  });

  it('rejects unauthenticated queue attempts and invalid guest credentials', async () => {
    const { service, port, base } = await listen();
    try {
      const { room, host } = await hostedTable(service, port, base);
      const missing = await openSocket(`ws://127.0.0.1:${port}/ws`);
      const rejected = await missing.waitFor((msg) => msg.type === 'error');
      assert.equal(rejected.reason, 'missing-connection-ticket');
      assert.equal(missing.messages.some((msg) => msg.type === 'hello'), false);
      missing.close();

      const issued = issueGuestCredential();
      const legacy = await openSocket(`ws://127.0.0.1:${port}/ws?token=${encodeURIComponent(issued.credential)}`);
      const refresh = await legacy.waitFor((msg) => msg.type === 'error');
      assert.equal(refresh.reason, 'client-refresh-required');
      assert.equal(legacy.messages.some((msg) => msg.type === 'hello'), false);
      legacy.close();

      const invalidTicket = await openSocket(`ws://127.0.0.1:${port}/ws?ticket=not-a-ticket`);
      const invalid = await invalidTicket.waitFor((msg) => msg.type === 'error');
      assert.equal(invalid.reason, 'invalid-connection-ticket');
      invalidTicket.close();

      const forged = `${issued.credential.slice(0, -2)}xx`;
      const expired = issueGuestCredential({ now: Date.now() - 60 * 24 * 60 * 60 * 1000 });
      for (const credential of [forged, expired.credential, `dev:${issued.userId}`, issued.userId, '']) {
        const res = await ticketFor(base, credential);
        assert.equal(res.status, 401, credential ? 'credential should be rejected' : 'missing credential should be rejected');
      }

      process.env.PLAY_POOL_MP_ALLOW_DEV_AUTH = '1';
      const devTicket = await ticketFor(base, 'dev:guest_unsigned');
      assert.equal(devTicket.status, 401);
      assert.equal((await devTicket.json()).reason, 'dev-auth-disabled');

      const guest = await issueGuest(base);
      const ticketRes = await ticketFor(base, guest.credential);
      const { ticket } = await ticketRes.json();
      const first = await openSocket(`ws://127.0.0.1:${port}/ws?ticket=${encodeURIComponent(ticket)}`);
      await first.waitFor((msg) => msg.type === 'hello');
      first.close();
      const reused = await openSocket(`ws://127.0.0.1:${port}/ws?ticket=${encodeURIComponent(ticket)}`);
      const reuseError = await reused.waitFor((msg) => msg.type === 'error');
      assert.equal(reuseError.reason, 'invalid-connection-ticket');
      reused.close();

      await sleep(50);
      assert.equal(room.queue.length, 0);
      assert.equal(room.callUp, null);
      host.close();
    } finally {
      await stop(service);
    }
  });

  it('keeps the public-table line limit for guests', async () => {
    const { service, port, base } = await listen();
    const clients = [];
    try {
      const { room, host } = await hostedTable(service, port, base);
      clients.push(host);
      room.seats[1].userId = 'sb_other';
      room.seats[1].displayName = 'Other';
      for (let i = 0; i < 30; i += 1) {
        room.queue.push({ userId: `guest_${String(i).padStart(24, '0')}`, displayName: `Queued ${i}`, ticket: `ticket-${i}`, joinedAt: Date.now() });
      }
      const guest = await issueGuest(base);
      const client = await connect(port, base, guest.credential);
      clients.push(client);
      client.send({ type: 'room.watch', roomId: room.roomId });
      await client.waitFor((msg) => msg.type === 'room.joined' && msg.spectator === true);
      client.send({ type: 'challenge.join_line', displayName: 'Guest' });
      const result = await client.waitFor((msg) => msg.type === 'challenge.result' && msg.action === 'challenge.join_line');
      assert.equal(result.ok, false);
      assert.equal(result.reason, 'line-full');
      assert.equal(room.queue.length, 30);
    } finally {
      for (const client of clients) client.close();
      await stop(service);
    }
  });

  it('preserves the public-table chat restriction for guests and allows registered chat', async () => {
    const { service, port, base } = await listen();
    const clients = [];
    try {
      const { room, host } = await hostedTable(service, port, base);
      clients.push(host);
      const guest = await issueGuest(base);
      const client = await connect(port, base, guest.credential);
      clients.push(client);
      client.send({ type: 'room.watch', roomId: room.roomId });
      const history = await client.waitFor((msg) => msg.type === 'chat.history' && msg.scope === 'table');
      assert.ok(Array.isArray(history.messages));

      client.send({ type: 'chat.send', scope: 'table', text: 'guest message' });
      const denied = await client.waitFor((msg) => msg.type === 'chat.error');
      assert.equal(denied.reason, 'sign-in-required');

      host.send({ type: 'chat.send', scope: 'table', text: 'host message' });
      const delivered = await client.waitFor((msg) => msg.type === 'chat.message' && msg.message?.text === 'host message');
      assert.equal(delivered.message.text, 'host message');
      assert.equal((room.chatLog || []).some((message) => message.text === 'guest message'), false);

      client.send({ type: 'lobby.join', displayName: 'Guest' });
      await client.waitFor((msg) => msg.type === 'chat.history' && msg.scope === 'lobby');
      client.send({ type: 'chat.send', scope: 'lobby', text: 'guest lobby message' });
      const lobby = await client.waitFor((msg) => msg.type === 'chat.message' && msg.scope === 'lobby');
      assert.equal(lobby.message.text, 'guest lobby message');
      assert.equal(lobby.message.role, 'guest');
    } finally {
      for (const client of clients) client.close();
      await stop(service);
    }
  });
});
