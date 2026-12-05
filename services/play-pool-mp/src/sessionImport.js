/**
 * Resolve FrontEnd GameSession modules for Node (no React).
 *
 * Prefer `nodeAuthorityApi.js` — same engine as the browser, without host React hooks.
 * Falls back to `index.js` only when the Node entry is missing (local older trees).
 *
 * Layouts:
 * - FrontEnd repo: services/play-pool-mp/src → ../../../src/...
 * - Monorepo root: services/play-pool-mp/src → ../../../FrontEnd/src/...
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SESSION_ROOT_CANDIDATES = [
  // FrontEnd/services/play-pool-mp (FrontRangeHub / Render)
  path.resolve(__dirname, '../../../src/components/tenball/session'),
  // Monorepo services/play-pool-mp
  path.resolve(__dirname, '../../../FrontEnd/src/components/tenball/session')
];

function resolveSessionModule() {
  for (const root of SESSION_ROOT_CANDIDATES) {
    const nodeApi = path.join(root, 'nodeAuthorityApi.js');
    if (fs.existsSync(nodeApi)) return nodeApi;
    const index = path.join(root, 'index.js');
    if (fs.existsSync(index)) return index;
  }
  return path.join(SESSION_ROOT_CANDIDATES[0], 'nodeAuthorityApi.js');
}

export const SESSION_MODULE_PATH = resolveSessionModule();

let cached = null;

export async function loadSessionApi() {
  if (cached) return cached;
  if (!fs.existsSync(SESSION_MODULE_PATH)) {
    throw new Error(`session-module-missing:${SESSION_MODULE_PATH}`);
  }
  cached = await import(pathToFileURL(SESSION_MODULE_PATH).href);
  return cached;
}
