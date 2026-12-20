/**
 * Play Pool — Correctness and Multiplayer Hardening, second pass.
 * H1: browser credential reuse, identity replacement, and signed-in independence.
 *
 * The identity module imports the shared Supabase client through a Vite alias.
 * esbuild bundles it in memory through its JavaScript API, and the generated
 * module is loaded from a data URL without writing a bundle to disk.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const frontendRoot = fileURLToPath(new URL('../../../../../', import.meta.url));
let identity;
const storage = new Map();
const sessionStorageMap = new Map();

function storageApi(map) {
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); }
  };
}

async function loadIdentity() {
  globalThis.localStorage = storageApi(storage);
  globalThis.sessionStorage = storageApi(sessionStorageMap);
  globalThis.window = { dispatchEvent() {}, addEventListener() {} };
  const built = await build({
    absWorkingDir: frontendRoot,
    entryPoints: ['src/components/tenball/online/mpIdentity.js'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    alias: { '@shared': join(frontendRoot, 'shared') },
    logLevel: 'silent',
    banner: {
      js: `import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(${JSON.stringify(pathToFileURL(join(frontendRoot, 'package.json')).href)});`
    }
  });
  assert.equal(built.errors.length, 0);
  assert.equal(built.outputFiles?.length, 1);
  const source = built.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(source, 'utf8').toString('base64')}`;
  identity = await import(dataUrl);
}

await loadIdentity();

function credential(userId, expiresAt) {
  return `guest:v1.${userId}.${expiresAt}.signature`;
}

describe('H1 guest credential client lifecycle', () => {
  it('reuses a stored credential that is not close to expiration', async () => {
    storage.clear();
    const userId = 'guest_aaaaaaaaaaaaaaaaaaaaaaaa';
    const token = credential(userId, Date.now() + 20 * 24 * 60 * 60 * 1000);
    storage.set('frph-play-pool-mp-guest-credential', token);
    storage.set('frph-play-pool-mp-guest-public-id', userId);
    let requests = 0;
    globalThis.fetch = async () => {
      requests += 1;
      throw new Error('unexpected request');
    };
    assert.equal(await identity.getPlayPoolMpGuestCredential(), token);
    assert.equal(await identity.getPlayPoolMpGuestCredential(), token);
    assert.equal(requests, 0);
  });

  it('clears the remembered room and records a notice when the guest identity changes', async () => {
    storage.clear();
    sessionStorageMap.clear();
    const previous = 'guest_bbbbbbbbbbbbbbbbbbbbbbbb';
    storage.set('frph-play-pool-mp-guest-credential', credential(previous, Date.now() - 1000));
    storage.set('frph-play-pool-mp-guest-public-id', previous);
    sessionStorageMap.set('frph-play-pool-mp-active-room', JSON.stringify({ roomId: 'old-room' }));
    const next = 'guest_cccccccccccccccccccccccc';
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        userId: next,
        credential: credential(next, Date.now() + 30 * 24 * 60 * 60 * 1000),
        expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
        identityReplaced: true
      })
    });
    await identity.getPlayPoolMpGuestCredential();
    assert.equal(sessionStorageMap.has('frph-play-pool-mp-active-room'), false);
    assert.match(identity.consumeGuestIdentityChangeNotice(), /new guest identity/);
    assert.equal(identity.getPlayPoolMpDevIdentity().userId, next);
  });

  it('requests a WebSocket ticket with the credential in the authorization header', async () => {
    let seen = null;
    globalThis.fetch = async (url, options) => {
      seen = { url: String(url), authorization: options.headers.authorization };
      return { ok: true, status: 200, json: async () => ({ ok: true, ticket: 'short-ticket' }) };
    };
    const ticket = await identity.requestPlayPoolMpWsTicket('guest:v1.example');
    assert.equal(ticket, 'short-ticket');
    assert.match(seen.url, /\/auth\/ws-ticket$/);
    assert.equal(seen.authorization, 'Bearer guest:v1.example');
    assert.equal(seen.url.includes('guest:v1.example'), false);
  });
});
