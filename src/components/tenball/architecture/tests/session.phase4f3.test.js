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
import {
  createSessionMatchRuntime,
  acquireSessionMount,
  releaseSessionMount,
  hasSessionMount,
  _resetSessionMountRegistryForTests
} from '../../session/host/createSessionMatchRuntime.js';
import {
  blockLegacyAuthority,
  resetLegacyAuthorityHits,
  readLegacyAuthorityHits
} from '../../session/host/sessionAuthorityGuards.js';
import {
  buildHostViewPatch,
  mapPendingDecisionToHostFlags
} from '../../session/host/syncHostViewFromSession.js';
import { applyPresentationPlan } from '../../session/host/applyPresentationPlan.js';
import { mapEventToPresentation } from '../../session/bridge/eventPresentation.js';
import { SESSION_EVENT_TYPES, SESSION_LIFECYCLE } from '../../session/contracts.js';

describe('Phase 4F.3 — engine selection (updated 4F.5 default-on)', () => {
  it('defaults on (session); explicit false selects legacy rollback', () => {
    assert.equal(isExperimentalSessionEngineEnabled({}), true);
    assert.equal(isExperimentalSessionEngineEnabled({ experimentalSessionEngine: false }), false);
    assert.equal(latchEngineModeForNewMatch({}), ENGINE_MODE_SESSION);
  });

  it('latches session mode when enabled (default path)', () => {
    assert.equal(
      latchEngineModeForNewMatch({ experimentalSessionEngine: true }),
      ENGINE_MODE_SESSION
    );
  });

  it('documents enable/disable paths', () => {
    const d = describeExperimentalEngineControl();
    assert.equal(d.version, EXPERIMENTAL_ENGINE_VERSION);
    assert.equal(d.default, ENGINE_MODE_SESSION);
    assert.equal(d.midMatchSwitch, false);
    assert.equal(d.legacyCodeRetained, true);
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

describe('Phase 4F.3 — session mount registry (HMR reattach)', () => {
  it('reattaches the same runtime and only starts once', () => {
    _resetSessionMountRegistryForTests();
    const key = 'test-pp-match-0';
    let factoryCalls = 0;
    const a = acquireSessionMount(key, () => {
      factoryCalls += 1;
      return createSessionMatchRuntime({
        discipline: 'onepocket',
        vsComputer: false,
        breakerSeat: 1,
        autoStartMatch: true
      });
    });
    assert.equal(a.created, true);
    assert.equal(factoryCalls, 1);
    const sessionId = a.runtime.getSnapshot().sessionId;
    const life = a.runtime.getSnapshot().lifecycle;

    const b = acquireSessionMount(key, () => {
      factoryCalls += 1;
      return createSessionMatchRuntime({
        discipline: 'onepocket',
        vsComputer: false,
        breakerSeat: 1,
        autoStartMatch: true
      });
    });
    assert.equal(b.created, false);
    assert.equal(factoryCalls, 1);
    assert.equal(b.runtime, a.runtime);
    assert.equal(b.runtime.getSnapshot().sessionId, sessionId);
    assert.equal(b.runtime.getSnapshot().lifecycle, life);
    assert.equal(hasSessionMount(key), true);

    let gameplayHits = 0;
    b.runtime.attachPresentation({
      onGameplay: () => { gameplayHits += 1; },
      onRender: () => {},
      onPresentation: () => {}
    });
    assert.ok(gameplayHits >= 1, 'reattach pushes current gameplay');

    releaseSessionMount(key);
    assert.equal(hasSessionMount(key), false);
    assert.equal(a.runtime.isDisposed(), true);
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
  it('buildHostViewPatch does not let flight render own isAnimating', () => {
    const patch = buildHostViewPatch({
      renderProj: {
        cueBall: { x: 1, y: 2, vx: 3, vy: 4 },
        balls: [{ id: 1, x: 10, y: 10 }],
        source: 'flight'
      },
      prev: { isAnimating: false }
    });
    // Render frames update balls only — gameplay lifecycle owns isAnimating.
    assert.equal(patch.isAnimating, undefined);
    assert.equal(patch.cueBall.x, 1);
    assert.equal(patch.balls.length, 1);
  });

  it('buildHostViewPatch does not force animating on table render (aim lines)', () => {
    const patch = buildHostViewPatch({
      renderProj: {
        cueBall: { x: 100, y: 150, vx: 0, vy: 0 },
        balls: [{ id: 1, x: 200, y: 150 }],
        source: 'table'
      },
      prev: { isAnimating: false }
    });
    assert.equal(patch.isAnimating, undefined);
    assert.equal(patch.cueBall.x, 100);
  });

  it('gameplay rack_active clears animating so aim UI can show', () => {
    const patch = buildHostViewPatch({
      gameplayProj: {
        lifecycle: 'rack_active',
        phase: 'break',
        shooter: 1,
        ballInHand: false
      },
      prev: { isAnimating: true }
    });
    assert.equal(patch.isAnimating, false);
  });

  it('break kitchen region does not sticky-set scratchOccurred after open play', () => {
    const onBreak = buildHostViewPatch({
      gameplayProj: {
        lifecycle: 'rack_active',
        phase: 'break',
        shooter: 1,
        ballInHand: false,
        cueRegion: 'kitchen'
      },
      prev: { scratchOccurred: false }
    });
    assert.equal(onBreak.scratchOccurred, false);

    const afterBreak = buildHostViewPatch({
      gameplayProj: {
        lifecycle: 'rack_active',
        phase: 'play',
        shooter: 1,
        ballInHand: false,
        cueRegion: null
      },
      prev: { scratchOccurred: true }
    });
    assert.equal(afterBreak.scratchOccurred, false);

    const kitchenBih = buildHostViewPatch({
      gameplayProj: {
        lifecycle: 'rack_active',
        phase: 'play',
        shooter: 2,
        ballInHand: true,
        cueRegion: 'kitchen'
      },
      prev: { scratchOccurred: false }
    });
    assert.equal(kitchenBih.scratchOccurred, true);
  });

  it('game-terminal announces named winner; game-complete does not double-splash', () => {
    const mapped = mapEventToPresentation({
      event: {
        type: SESSION_EVENT_TYPES.SETTLEMENT_COMMITTED,
        seq: 1,
        payload: { gameTerminal: { winner: 1, reason: 'money-ball' } }
      },
      snapshot: { match: { wins: { 1: 1, 2: 0 } }, discipline: 'nineball' },
      names: { 1: 'Alex', 2: 'Sam' }
    });
    assert.equal(mapped.plans[0].kind, 'game-terminal');
    assert.match(mapped.plans[0].tip, /Alex wins/);

    const splashes = [];
    applyPresentationPlan(
      { kind: 'game-complete', tip: 'should-not-splash', winner: 1 },
      { showSplash: (lines) => splashes.push(lines), onGameTerminal: () => {} }
    );
    assert.equal(splashes.length, 0);

    applyPresentationPlan(
      { kind: 'game-terminal', tip: 'Alex wins', winner: 1 },
      { showSplash: (lines) => splashes.push(lines), onGameTerminal: () => {} }
    );
    assert.deepEqual(splashes[0], ['Alex wins']);
  });

  it('mapPendingDecisionToHostFlags does not treat choose-pocket as illegal-break', () => {
    const pocket = mapPendingDecisionToHostFlags({ kind: 'choose-pocket' });
    assert.equal(pocket.showIllegalBreakOption, false);
    assert.equal(pocket.showPocketChoice, true);
    const eight = mapPendingDecisionToHostFlags({ kind: 'illegal-break-rerack' });
    assert.equal(eight.showIllegalBreakOption, true);
    assert.equal(eight.showPocketChoice, false);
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

  it('applyPresentationPlan routes game-terminal winner for scoreboard', () => {
    const terminals = [];
    applyPresentationPlan(
      {
        kind: 'game-terminal',
        winner: 1,
        reason: 'money-ball',
        tip: 'money-ball'
      },
      {
        onGameTerminal: (plan) => terminals.push(plan),
        showSplash: () => {}
      }
    );
    assert.equal(terminals.length, 1);
    assert.equal(terminals[0].winner, 1);
    assert.equal(terminals[0].kind, 'game-terminal');
  });
});
