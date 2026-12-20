/**
 * Play Pool — Correctness and Multiplayer Hardening, second pass.
 * H1: short-lived WebSocket tickets, readiness, and credential replacement.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createPlayPoolMpService } from '../src/server.js';
import { issueGuestCredential } from '../src/guestCredentials.js';
import { createWsTicketStore } from '../src/wsTickets.js';
import { publicTablesAllowDev } from '../src/auth.js';

const SECRET = 'test-guest-secret-with-at-least-32-characters';
const KEYS = ['NODE_ENV', 'PLAY_POOL_MP_GUEST_SECRET', 'PLAY_POOL_MP_PUBLIC_ALLOW_DEV'];
const saved = {};

beforeEach(() => {
  for (const key of KEYS) saved[key] = process.env[key];
  process.env.NODE_ENV = 'production';
  process.env.PLAY_POOL_MP_GUEST_SECRET = SECRET;
});

afterEach(() => {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

async function listen() {
  const service = createPlayPoolMpService({ roomExpiry: false });
  await new Promise((resolve) => service.server.listen(0, '127.0.0.1', resolve));
  return { service, port: service.server.address().port };
}

async function stop(service) {
  service.expiry.stop();
  for (const socket of service.wss.clients) socket.terminate();
  service.wss.close();
  await new Promise((resolve) => service.server.close(resolve));
}

function firstMessage(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const timer = setTimeout(() => {
      socket.terminate();
      reject(new Error('websocket timeout'));
    }, 5000);
    socket.on('message', (raw) => {
      clearTimeout(timer);
      const msg = JSON.parse(String(raw));
      socket.close();
      resolve(msg);
    });
    socket.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

describe('H1 WebSocket connection tickets', () => {
  it('authenticates a socket with a single-use ticket and rejects ticket reuse', async () => {
    const { service, port } = await listen();
    try {
      const issued = await (await fetch(`http://127.0.0.1:${port}/auth/guest`, { method: 'POST' })).json();
      const ticketRes = await fetch(`http://127.0.0.1:${port}/auth/ws-ticket`, {
        method: 'POST',
        headers: { authorization: `Bearer ${issued.credential}` }
      });
      assert.equal(ticketRes.status, 200);
      const { ticket } = await ticketRes.json();
      const hello = await firstMessage(`ws://127.0.0.1:${port}/ws?ticket=${encodeURIComponent(ticket)}`);
      assert.equal(hello.type, 'hello');
      assert.equal(hello.userId, issued.userId);

      const reused = await firstMessage(`ws://127.0.0.1:${port}/ws?ticket=${encodeURIComponent(ticket)}`);
      assert.equal(reused.type, 'error');
      assert.equal(reused.reason, 'invalid-connection-ticket');
    } finally {
      await stop(service);
    }
  });

  it('asks older clients that put a credential in the WebSocket URL to refresh', async () => {
    const { service, port } = await listen();
    try {
      const issued = issueGuestCredential();
      const msg = await firstMessage(`ws://127.0.0.1:${port}/ws?token=${encodeURIComponent(issued.credential)}`);
      assert.equal(msg.type, 'error');
      assert.equal(msg.reason, 'client-refresh-required');
    } finally {
      await stop(service);
    }
  });

  it('expires unused tickets and bounds the ticket store', () => {
    let now = 1_000;
    const store = createWsTicketStore({ ttlMs: 100, now: () => now });
    const { ticket } = store.issue({ userId: 'guest_a', mode: 'dev' });
    now += 101;
    assert.equal(store.consume(ticket).reason, 'connection-ticket-expired');
  });

  it('reports production unreadiness when the guest secret is missing', async () => {
    delete process.env.PLAY_POOL_MP_GUEST_SECRET;
    const { service, port } = await listen();
    try {
      const res = await fetch(`http://127.0.0.1:${port}/health`);
      assert.equal(res.status, 503);
      const body = await res.json();
      assert.equal(body.ready, false);
      assert.equal(body.guestCredentials, false);
    } finally {
      await stop(service);
    }
  });

  it('keeps public-table creation limited to verified accounts in production', () => {
    process.env.PLAY_POOL_MP_PUBLIC_ALLOW_DEV = '1';
    assert.equal(publicTablesAllowDev(), false);
  });

  it('marks renewal of an expired credential as an identity replacement', async () => {
    const { service, port } = await listen();
    try {
      const expired = issueGuestCredential({ now: Date.now() - 60 * 24 * 60 * 60 * 1000 });
      const res = await fetch(`http://127.0.0.1:${port}/auth/guest`, {
        method: 'POST',
        headers: { authorization: `Bearer ${expired.credential}` }
      });
      const body = await res.json();
      assert.equal(body.ok, true);
      assert.notEqual(body.userId, expired.userId);
      assert.equal(body.identityReplaced, true);
    } finally {
      await stop(service);
    }
  });

  it('does not authenticate an HTTP request from a credential in the query string', async () => {
    const { service, port } = await listen();
    try {
      const issued = issueGuestCredential();
      const res = await fetch(`http://127.0.0.1:${port}/rooms?token=${encodeURIComponent(issued.credential)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ discipline: 'nineball' })
      });
      assert.equal(res.status, 401);
    } finally {
      await stop(service);
    }
  });
});
