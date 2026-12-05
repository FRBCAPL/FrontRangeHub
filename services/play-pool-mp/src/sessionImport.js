/**
 * Resolve FrontEnd GameSession modules (no React).
 * Supports both layouts:
 * - FrontEnd repo: services/play-pool-mp/src → ../../../src/...
 * - Monorepo root: services/play-pool-mp/src → ../../../FrontEnd/src/...
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SESSION_CANDIDATES = [
  // FrontEnd/services/play-pool-mp (FrontRangeHub / Render)
  path.resolve(__dirname, '../../../src/components/tenball/session/index.js'),
  // Monorepo services/play-pool-mp
  path.resolve(__dirname, '../../../FrontEnd/src/components/tenball/session/index.js')
];

export const SESSION_MODULE_PATH = SESSION_CANDIDATES.find((p) => fs.existsSync(p))
  || SESSION_CANDIDATES[0];

let cached = null;

export async function loadSessionApi() {
  if (cached) return cached;
  if (!fs.existsSync(SESSION_MODULE_PATH)) {
    throw new Error(`session-module-missing:${SESSION_MODULE_PATH}`);
  }
  cached = await import(pathToFileURL(SESSION_MODULE_PATH).href);
  return cached;
}
