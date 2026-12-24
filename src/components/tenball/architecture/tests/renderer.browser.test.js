/**
 * Browser renderer checks. Starts its own Vite server so the suite does not
 * depend on an already-running local Play Pool process.
 *
 * Prerequisites:
 * - Python Playwright (`pip install playwright` and `playwright install msedge firefox webkit`)
 * - Microsoft Edge for the default engine
 * Firefox and WebKit remain optional follow-up engines for this renderer check.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';

const here = dirname(fileURLToPath(import.meta.url));
const front = join(here, '..', '..', '..', '..', '..');

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
    server.on('error', reject);
  });
}

async function waitFor(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      /* retry */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`timed out waiting for ${url}`);
}

describe('integrated renderer browser workflow', () => {
  it('starts its own Vite server and checks public gating, refine and cleanup', async () => {
    const port = await freePort();
    const origin = `http://127.0.0.1:${port}`;
    const vite = spawn(
      process.execPath,
      [join(front, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(port), '--strictPort', '--host', '127.0.0.1'],
      { cwd: front, stdio: 'ignore' }
    );
    try {
      await waitFor(`${origin}/table.glb`);
      const result = spawnSync(
        'python',
        [join(here, 'renderer.browser.py'), origin, 'edge'],
        { encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024 }
      );
      assert.equal(result.status, 0, result.stderr || result.stdout);
      const payload = JSON.parse(result.stdout);
      assert.equal(payload.public.play3d, false);
      assert.equal(payload.public.lab, false);
      assert.match(payload.labHash, /play-pool/);
      assert.equal(payload.render.ok, true);
      assert.equal(payload.render.models, 16);
      assert.equal(payload.render.refined, true);
      assert.ok(payload.render.settled.width > payload.render.aiming.width);
      assert.equal(payload.render.reused, payload.render.first);
      assert.equal(payload.render.afterLost, true);
      assert.equal(payload.render.recovered, true);
    } finally {
      vite.kill();
    }
  });
});
