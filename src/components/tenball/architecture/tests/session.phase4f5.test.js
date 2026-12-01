/**
 * Phase 4F.5 step 1 — production default is session; legacy rollback retained.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ENGINE_MODE_LEGACY,
  ENGINE_MODE_SESSION,
  EXPERIMENTAL_ENGINE_VERSION,
  describeExperimentalEngineControl,
  isExperimentalSessionEngineEnabled,
  latchEngineModeForNewMatch
} from '../../session/experimentalEngine.js';

const here = dirname(fileURLToPath(import.meta.url));

describe('Phase 4F.5 — staged default-on (legacy retained)', () => {
  it('admin defaults enable session engine', () => {
    const store = readFileSync(
      join(here, '..', '..', 'admin', 'playPoolAdminStore.js'),
      'utf8'
    );
    assert.match(store, /experimentalSessionEngine:\s*true/);
    assert.equal(EXPERIMENTAL_ENGINE_VERSION, '4f.5');
    assert.equal(describeExperimentalEngineControl().default, ENGINE_MODE_SESSION);
  });

  it('missing or empty settings latch session; false latches legacy', () => {
    assert.equal(latchEngineModeForNewMatch(undefined), ENGINE_MODE_SESSION);
    assert.equal(latchEngineModeForNewMatch({}), ENGINE_MODE_SESSION);
    assert.equal(
      latchEngineModeForNewMatch({ experimentalSessionEngine: false }),
      ENGINE_MODE_LEGACY
    );
    assert.equal(isExperimentalSessionEngineEnabled({ experimentalSessionEngine: true }), true);
  });

  it('admin settings UI still exposes the engine toggle (rollback path)', () => {
    const src = readFileSync(
      join(here, '..', '..', 'admin', 'PlayPoolAdminSettings.jsx'),
      'utf8'
    );
    assert.match(src, /admin-experimental-session-engine/);
    assert.match(src, /legacy rollback/i);
    assert.match(src, /production default/i);
  });

  it('SimplePoolGame still accepts sessionEngine prop (dual path retained)', () => {
    const src = readFileSync(join(here, '..', '..', 'SimplePoolGame.jsx'), 'utf8');
    assert.match(src, /sessionEngine\s*=\s*false/);
    assert.match(src, /sessionMode/);
  });
});
