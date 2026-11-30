/**
 * Phase 4F.3 — experimental engine selection + session host runtime.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ENGINE_MODE_LEGACY,
  ENGINE_MODE_SESSION,
  latchEngineModeForNewMatch,
  isExperimentalSessionEngineEnabled,
  describeExperimentalEngineControl,
  EXPERIMENTAL_ENGINE_VERSION
} from '../../session/experimentalEngine.js';
import { createSessionMatchRuntime } from '../../session/host/createSessionMatchRuntime.js';
import {
  blockLegacyAuthority,
  resetLegacyAuthorityHits,
  readLegacyAuthorityHits
} from '../../session/host/sessionAuthorityGuards.js';
import { buildHostViewPatch } from '../../session/host/syncHostViewFromSession.js';
import { applyPresentationPlan } from '../../session/host/applyPresentationPlan.js';
import { SESSION_LIFECYCLE } from '../../session/contracts.js';

describe('Phase 4F.3 — experimental engine selection', () => {
  it('defaults off', () => {
    assert.equal(isExperimentalSessionEngineEnabled({}), false);
    assert.equal(isExperimentalSessionEngineEnabled({ experimentalSessionEngine: false }), false);
    assert.equal(latchEngineModeForNewMatch({}), ENGINE_MODE_LEGACY);
  });

  it('latches session mode only when explicitly enabled', () => {
    assert.equal(
      latchEngineModeForNewMatch({ experimentalSessionEngine: true }),
      ENGINE_MODE_SESSION
    );
  });

  it('documents enable/disable paths', () => {
    const d = describeExperimentalEngineControl();
    assert.equal(d.version, EXPERIMENTAL_ENGINE_VERSION);
    assert.equal(d.default, ENGINE_MODE_LEGACY);
    assert.equal(d.midMatchSwitch, false);
    assert.match(d.enablePath, /Admin/i);
  });
});

describe('Phase 4F.3 — session match runtime', () => {
  it('starts a nineball match under session authority', () => {
    const runtime = createSessionMatchRuntime({
      discipline: 'nineball',
      vsComputer: true,
      breakerSeat: 1,
      names: { 1: 'A', 2: 'CPU' },
      autoStartMatch: true,
      onGameplay: () => {},
      onRender: () => {},
      onPresentation: () => {}
    });
    assert.equal(runtime.engineMode, 'session');
    assert.equal(runtime.getSnapshot().lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
    assert.equal(runtime.getSnapshot().discipline, 'nineball');
    runtime.dispose();
    assert.equal(runtime.isDisposed(), true);
  });

  it('supports all four shipping disciplines', () => {
    for (const discipline of ['eightball', 'nineball', 'tenball', 'onepocket']) {
      const runtime = createSessionMatchRuntime({
        discipline,
        vsComputer: false,
        breakerSeat: 1,
        autoStartMatch: true
      });
      const life = runtime.getSnapshot().lifecycle;
      // One Pocket may open in awaiting_decision (pocket choice) before rack_active.
      assert.ok(
        life === SESSION_LIFECYCLE.RACK_ACTIVE
        || life === SESSION_LIFECYCLE.AWAITING_DECISION,
        `${discipline}:${life}`
      );
      assert.equal(runtime.getSnapshot().discipline, discipline);
      runtime.dispose();
    }
  });

  it('human shot goes through session without legacy settle', () => {
    resetLegacyAuthorityHits();
    const runtime = createSessionMatchRuntime({
      discipline: 'nineball',
      vsComputer: false,
      breakerSeat: 1,
      autoStartMatch: true
    });
    const shot = runtime.human.commitAndBeginShot({
      angle: 0,
      power: 0.4,
      timingOffset: 0
    });
    assert.equal(shot.ok, true);
    assert.equal(runtime.getSnapshot().lifecycle, SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
    // Drive to rest via session physics (not host animateBalls). Bridge may hold
    // the animation owner — force bypass is test-only, never a dual settle path.
    runtime.bridge.stopAnimation?.();
    const ran = runtime.session.runPhysicsUntilRest({ forceBypassAnimationOwner: true });
    assert.equal(ran.ok, true);
    const life = runtime.getSnapshot().lifecycle;
    assert.ok(
      life === SESSION_LIFECYCLE.RACK_ACTIVE
      || life === SESSION_LIFECYCLE.AWAITING_DECISION
      || life === SESSION_LIFECYCLE.GAME_COMPLETE
      || life === SESSION_LIFECYCLE.MATCH_COMPLETE,
      life
    );
    assert.equal(readLegacyAuthorityHits().length, 0);
    runtime.dispose();
  });
});

describe('Phase 4F.3 — dual authority guards', () => {
  it('records blocked legacy calls', () => {
    resetLegacyAuthorityHits();
    blockLegacyAuthority('animateBalls', { strict: false });
    blockLegacyAuthority('commitRotationPlan', { strict: false });
    const hits = readLegacyAuthorityHits().map((h) => h.label);
    assert.deepEqual(hits, ['animateBalls', 'commitRotationPlan']);
  });
});

describe('Phase 4F.3 — host view + presentation helpers', () => {
  it('buildHostViewPatch marks flight as animating', () => {
    const patch = buildHostViewPatch({
      renderProj: {
        cueBall: { x: 1, y: 2, vx: 3, vy: 4 },
        balls: [{ id: 1, x: 10, y: 10 }],
        source: 'flight'
      },
      prev: {}
    });
    assert.equal(patch.isAnimating, true);
    assert.equal(patch.cueBall.x, 1);
    assert.equal(patch.balls.length, 1);
  });

  it('applyPresentationPlan routes foul tips', () => {
    const tips = [];
    const splashes = [];
    applyPresentationPlan(
      {
        kind: 'foul',
        tipId: 'scratch',
        tip: 'Scratch',
        splashPrimary: 'Scratch!'
      },
      {
        offerTableTip: (id, tip) => tips.push({ id, tip }),
        showSplash: (lines, tone) => splashes.push({ lines, tone })
      }
    );
    assert.equal(tips[0].id, 'scratch');
    assert.equal(splashes[0].tone, 'foul');
  });
});
