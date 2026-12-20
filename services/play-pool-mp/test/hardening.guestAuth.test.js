/**
 * Play Pool — Correctness and Multiplayer Hardening.
 * H1: server-issued guest credentials and production fail-closed authentication.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { issueGuestCredential, verifyGuestCredential, issueOrRenewGuestCredential } from '../src/guestCredentials.js';
import { resolveAuthToken, parseAuthToken } from '../src/auth.js';
import { createPlayPoolMpService } from '../src/server.js';
const SECRET = 'test-guest-secret-with-at-least-32-characters';
const saved = {};
const KEYS = ['NODE_ENV', 'PLAY_POOL_MP_GUEST_SECRET', 'PLAY_POOL_MP_ALLOW_DEV_AUTH', 'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'];

beforeEach(() => {
  for (const key of KEYS) saved[key] = process.env[key];
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.VITE_SUPABASE_ANON_KEY;
});

afterEach(() => {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe('H1 guest authentication', () => {
  it('issues a signed credential whose public id alone cannot authenticate in production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.PLAY_POOL_MP_GUEST_SECRET = SECRET;
    const issued = issueGuestCredential();
    assert.equal(issued.ok, true);
    assert.match(issued.userId, /^guest_[a-f0-9]{24}$/);
    assert.notEqual(issued.credential, issued.userId);

    const accepted = await resolveAuthToken(issued.credential);
    assert.equal(accepted.ok, true);
    assert.equal(accepted.userId, issued.userId);

    const byPublicId = await resolveAuthToken(`dev:${issued.userId}`);
    assert.equal(byPublicId.ok, false);
    assert.equal(byPublicId.reason, 'dev-auth-disabled');

    const unsigned = await resolveAuthToken(`guest:${issued.userId}`);
    assert.equal(unsigned.ok, false);
  });

  it('rejects production legacy guest tokens even when legacy dev auth is enabled', async () => {
    process.env.NODE_ENV = 'production';
    process.env.PLAY_POOL_MP_GUEST_SECRET = SECRET;
    process.env.PLAY_POOL_MP_ALLOW_DEV_AUTH = '1';
    const result = await resolveAuthToken('dev:guest_victim');
    assert.equal(result.ok, false);
    assert.equal(parseAuthToken('dev:guest_victim').ok, false);
  });

  it('rejects a credential whose public id or signature was changed', () => {
    process.env.NODE_ENV = 'production';
    process.env.PLAY_POOL_MP_GUEST_SECRET = SECRET;
    const issued = issueGuestCredential();
    const other = issueGuestCredential();
    const parts = issued.credential.split('.');
    const swapped = [parts[0], other.userId, parts[2], parts[3]].join('.');
    assert.equal(verifyGuestCredential(swapped).ok, false);
    const tampered = `${issued.credential.slice(0, -2)}xx`;
    assert.equal(verifyGuestCredential(tampered).ok, false);
  });

  it('rejects expired credentials', () => {
    process.env.PLAY_POOL_MP_GUEST_SECRET = SECRET;
    const issued = issueGuestCredential({ now: Date.now() - 60 * 24 * 60 * 60 * 1000 });
    assert.equal(verifyGuestCredential(issued.credential).reason, 'guest-credential-expired');
  });

  it('renews the same public id only for a valid credential', () => {
    process.env.PLAY_POOL_MP_GUEST_SECRET = SECRET;
    const issued = issueGuestCredential();
    const renewed = issueOrRenewGuestCredential(issued.credential);
    assert.equal(renewed.userId, issued.userId);
    const forged = issueOrRenewGuestCredential('guest:v1.guest_aaaaaaaaaaaaaaaaaaaaaaaa.9999999999999.forged');
    assert.notEqual(forged.userId, 'guest_aaaaaaaaaaaaaaaaaaaaaaaa');
  });

  it('fails closed in production when the guest signing secret is missing', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.PLAY_POOL_MP_GUEST_SECRET;
    process.env.PLAY_POOL_MP_GUEST_SECRET = '';
    assert.equal(issueGuestCredential().ok, false);
    const result = await resolveAuthToken('guest:v1.guest_aaaaaaaaaaaaaaaaaaaaaaaa.9999999999999.sig');
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'guest-auth-not-configured');
    assert.equal((await resolveAuthToken('dev:guest_any')).ok, false);
  });

  it('fails closed in production when the signing secret is too short', () => {
    process.env.NODE_ENV = 'production';
    process.env.PLAY_POOL_MP_GUEST_SECRET = 'short';
    assert.equal(issueGuestCredential().reason, 'guest-auth-not-configured');
  });

  it('keeps legacy development guest tokens outside production', async () => {
    process.env.NODE_ENV = 'development';
    delete process.env.PLAY_POOL_MP_ALLOW_DEV_AUTH;
    const result = await resolveAuthToken('dev:guest_local');
    assert.equal(result.ok, true);
    assert.equal(result.userId, 'guest_local');
  });

  it('does not let a guest credential claim a signed-in account id', async () => {
    process.env.NODE_ENV = 'production';
    process.env.PLAY_POOL_MP_GUEST_SECRET = SECRET;
    const result = await resolveAuthToken('guest:v1.sb_account.9999999999999.sig');
    assert.equal(result.ok, false);
  });

  it('serves guest credentials over HTTP and accepts them when joining a room', async () => {
    process.env.NODE_ENV = 'production';
    process.env.PLAY_POOL_MP_GUEST_SECRET = SECRET;
    const service = createPlayPoolMpService({ roomExpiry: false });
    await new Promise((resolve) => service.server.listen(0, '127.0.0.1', resolve));
    const port = service.server.address().port;
    try {
      const issuedRes = await fetch(`http://127.0.0.1:${port}/auth/guest`, { method: 'POST' });
      assert.equal(issuedRes.status, 200);
      const issued = await issuedRes.json();
      const created = await fetch(`http://127.0.0.1:${port}/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${issued.credential}` },
        body: JSON.stringify({ discipline: 'nineball' })
      });
      assert.equal(created.status, 201);
      const room = (await created.json()).room;
      assert.equal(room.seats[0].userId, issued.userId);

      const impersonation = await fetch(`http://127.0.0.1:${port}/rooms/join`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer dev:${issued.userId}` },
        body: JSON.stringify({ code: room.code })
      });
      assert.equal(impersonation.status, 401);

      const renewedRes = await fetch(`http://127.0.0.1:${port}/auth/guest`, {
        method: 'POST',
        headers: { authorization: `Bearer ${issued.credential}` }
      });
      const renewed = await renewedRes.json();
      assert.equal(renewed.userId, issued.userId);
      const rejoin = await fetch(`http://127.0.0.1:${port}/rooms/join`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${renewed.credential}` },
        body: JSON.stringify({ code: room.code })
      });
      assert.equal(rejoin.status, 200);
      assert.equal((await rejoin.json()).rejoined, true);
    } finally {
      service.expiry.stop();
      service.wss.close();
      await new Promise((resolve) => service.server.close(resolve));
    }
  });
});