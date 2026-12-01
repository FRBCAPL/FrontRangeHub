/**
 * Phase 4F.5 step 2 — GameSession sole engine; legacy retired.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ENGINE_MODE_SESSION,
  EXPERIMENTAL_ENGINE_VERSION,
  describeExperimentalEngineControl,
  isExperimentalSessionEngineEnabled,
  latchEngineModeForNewMatch
} from '../../session/experimentalEngine.js';

const here = dirname(fileURLToPath(import.meta.url));

describe('Phase 4F.5 — legacy retired (session sole authority)', () => {
  it('engine helpers always select session', () => {
    assert.equal(EXPERIMENTAL_ENGINE_VERSION, '4f.5-step2');
    assert.equal(latchEngineModeForNewMatch(), ENGINE_MODE_SESSION);
    assert.equal(latchEngineModeForNewMatch({ experimentalSessionEngine: false }), ENGINE_MODE_SESSION);
    assert.equal(isExperimentalSessionEngineEnabled(), true);
    assert.equal(isExperimentalSessionEngineEnabled({ experimentalSessionEngine: false }), true);
    const d = describeExperimentalEngineControl();
    assert.equal(d.default, ENGINE_MODE_SESSION);
    assert.equal(d.legacyCodeRetained, false);
    assert.equal(d.soleEngine, ENGINE_MODE_SESSION);
  });

  it('admin settings no longer expose an engine toggle', () => {
    const store = readFileSync(
      join(here, '..', '..', 'admin', 'playPoolAdminStore.js'),
      'utf8'
    );
    const ui = readFileSync(
      join(here, '..', '..', 'admin', 'PlayPoolAdminSettings.jsx'),
      'utf8'
    );
    assert.doesNotMatch(store, /experimentalSessionEngine/);
    assert.doesNotMatch(ui, /admin-experimental-session-engine/);
    assert.doesNotMatch(ui, /legacy rollback/i);
  });

  it('SimplePoolGame hosts session only (no legacy animateBalls settle)', () => {
    const src = readFileSync(join(here, '..', '..', 'SimplePoolGame.jsx'), 'utf8');
    assert.match(src, /sessionMode = true/);
    assert.match(src, /data-engine="session"/);
    assert.doesNotMatch(src, /const animateBalls = useCallback/);
    assert.doesNotMatch(src, /commitRotationPlan\(/);
    assert.doesNotMatch(src, /blockLegacyAuthority\(/);
  });

  it('TenBallTutorial always mounts session + onMatchWins', () => {
    const src = readFileSync(join(here, '..', '..', '..', 'TenBallTutorial.jsx'), 'utf8');
    assert.match(src, /sessionEngine/);
    assert.match(src, /onMatchWins=\{handleMatchWins\}/);
    assert.doesNotMatch(src, /latchedEngineMode/);
    assert.doesNotMatch(src, /latchEngineModeForNewMatch/);
  });
});
