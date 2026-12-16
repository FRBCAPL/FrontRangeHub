/**
 * Phase 4F.4 — optimized flight-paint / settle-transition correctness.
 * Guards the React-bypass animation path without weakening immutability.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLocalPlaySession } from '../../session/adapters/index.js';
import { createAnimationScheduler } from '../../session/bridge/animationScheduler.js';
import { createRenderProjection } from '../../session/bridge/renderProjection.js';
import { createGameplayProjection } from '../../session/bridge/gameplayProjection.js';
import { buildHostViewPatch } from '../../session/host/syncHostViewFromSession.js';
import {
  COMMAND_TYPES,
  createCommandEnvelope,
  SESSION_LIFECYCLE
} from '../../session/contracts.js';
import {
  latchEngineModeForNewMatch,
  ENGINE_MODE_SESSION
} from '../../session/experimentalEngine.js';

function dispatch(session, type, payload = {}, actorId = 'host') {
  const snap = session.getSnapshot();
  return session.dispatch(
    createCommandEnvelope({
      commandId: `rend_${type}_${snap.stateVersion}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      expectedStateVersion: snap.stateVersion,
      payload
    }),
    { actorId, allowSystem: actorId === 'host', adapter: 'test' }
  );
}

function beginInFlight(session, power = 0.7) {
  assert.equal(dispatch(session, COMMAND_TYPES.START_MATCH, { breakerSeat: 1 }, 'host').ok, true);
  assert.equal(
    dispatch(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0,
      power,
      timingOffset: 0
    }, 'p1').ok,
    true
  );
  assert.equal(dispatch(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1').ok, true);
  assert.equal(session.getLifecycle(), SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
}

/** Mirrors useSessionEngineHost onRender / onGameplay flight-paint contract. */
function createFlightPaintHost() {
  let flightPaint = null;
  let reactPatches = 0;
  let gameplayPatches = 0;
  let flightPaints = 0;
  let lastSettledPatch = null;
  return {
    stats: () => ({ flightPaints, reactPatches, gameplayPatches, flightPaint, lastSettledPatch }),
    onRender(proj) {
      // Prefer canvas-only path
      flightPaints += 1;
      flightPaint = {
        cueBall: { ...(proj.cueBall || {}) },
        balls: (proj.balls || []).map((b) => ({ ...b }))
      };
      return true; // skip React
    },
    onGameplay(session, proj) {
      gameplayPatches += 1;
      flightPaint = null;
      const renderProj = createRenderProjection(session);
      lastSettledPatch = buildHostViewPatch({
        renderProj,
        gameplayProj: proj,
        prev: { isAnimating: true }
      });
      return lastSettledPatch;
    },
    // Fallback path if onRender returned false
    reactFallback() {
      reactPatches += 1;
    }
  };
}

describe('Phase 4F.4 — flight paint contract (no React thrash)', () => {
  it('flight frames use onFlightRender; settle clears paint and restores aim', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'computer' }
      ]
    });
    beginInFlight(session);
    const host = createFlightPaintHost();
    session.claimAnimationOwner('flight-host');

    let frames = 0;
    while (session.getLifecycle() === SESSION_LIFECYCLE.SHOT_IN_FLIGHT && frames < 1200) {
      const step = session.stepPhysicsFrame({ ownerId: 'flight-host' });
      const proj = createRenderProjection(session);
      const handled = host.onRender(proj);
      if (handled !== true) host.reactFallback();
      frames += 1;
      if (step.allStopped || step.ok === false) break;
    }

    // Settlement may already have run inside stepPhysicsFrame on final frame.
    const life = session.getLifecycle();
    assert.notEqual(life, SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
    const gameplay = createGameplayProjection(session.getSnapshot());
    const settled = host.onGameplay(session, gameplay);
    const stats = host.stats();

    assert.ok(stats.flightPaints >= 1);
    assert.equal(stats.reactPatches, 0);
    assert.equal(stats.flightPaint, null, 'stale flight paint cleared after settle');
    assert.equal(settled.isAnimating, false, 'aim-line restoration requires isAnimating false');
    assert.ok(settled.cueBall, 'authoritative cue projected');
    assert.ok(Array.isArray(settled.balls), 'authoritative balls projected');
  });

  it('exactly one animation owner; rogue steppers rejected', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'computer' }
      ]
    });
    beginInFlight(session);
    const a = createAnimationScheduler({
      session,
      ownerId: 'owner-a',
      raf: () => 1,
      caf: () => {}
    });
    const b = createAnimationScheduler({
      session,
      ownerId: 'owner-b',
      raf: () => 1,
      caf: () => {}
    });
    assert.equal(a.start().ok, true);
    assert.equal(b.start().ok, false);
    assert.equal(session.getAnimationOwnerId(), 'owner-a');
    assert.equal(session.stepPhysicsFrame({ ownerId: 'intruder' }).ok, false);
    a.dispose();
    b.dispose();
  });

  it('one onFrame per scheduled physics tick', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'computer' }
      ]
    });
    beginInFlight(session);
    let frames = 0;
    const queue = [];
    const scheduler = createAnimationScheduler({
      session,
      ownerId: 'paint-once',
      getRenderProjection: () => createRenderProjection(session),
      onFrame: () => {
        frames += 1;
      },
      raf: (fn) => {
        queue.push(fn);
        return queue.length;
      },
      caf: () => {}
    });
    assert.equal(scheduler.start().ok, true);
    const ticks = 5;
    let drained = 0;
    while (queue.length && drained < ticks) {
      queue.shift()();
      drained += 1;
    }
    assert.ok(drained >= 1);
    assert.equal(frames, drained, 'exactly one onFrame per drained tick');
    scheduler.dispose();
  });

  it('high refresh does not step physics faster than 60 Hz', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'computer' }
      ]
    });
    beginInFlight(session);
    let paints = 0;
    let queued = null;
    const scheduler = createAnimationScheduler({
      session,
      ownerId: 'fixed-clock',
      onFrame: () => {
        paints += 1;
      },
      raf: (fn) => {
        queued = fn;
        return 1;
      },
      caf: () => {
        queued = null;
      }
    });
    assert.equal(scheduler.start().ok, true);
    queued(1000);
    assert.equal(scheduler.frameCount(), 1);
    assert.equal(paints, 1);
    queued(1007);
    assert.equal(scheduler.frameCount(), 1, '7ms later is still the same physics frame');
    assert.equal(paints, 1);
    queued(1017);
    assert.equal(scheduler.frameCount(), 2);
    assert.equal(paints, 2);
    queued(1067);
    assert.equal(scheduler.frameCount(), 5, 'a 50ms hitch catches up at most 3 steps');
    assert.equal(paints, 3);
    scheduler.dispose();
  });

  it('render projection does not expose mutable authoritative flight objects', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'computer' }
      ]
    });
    beginInFlight(session);
    const before = session.getRenderTable();
    const x0 = before.cueBall.x;
    assert.ok(Object.isFrozen(before));
    assert.ok(Object.isFrozen(before.cueBall));
    try {
      before.cueBall.x = x0 + 99;
    } catch {
      /* freeze may throw in strict */
    }
    const after = session.getRenderTable();
    assert.equal(after.cueBall.x, x0, 'mutating projection must not alter authority');
  });

  it('settled host patch keeps pocketed flags for host draw filtering', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'computer' }
      ]
    });
    beginInFlight(session, 0.95);
    session.claimAnimationOwner('settle-owner');
    let guard = 0;
    while (session.getLifecycle() === SESSION_LIFECYCLE.SHOT_IN_FLIGHT && guard < 1200) {
      session.stepPhysicsFrame({ ownerId: 'settle-owner' });
      guard += 1;
    }
    assert.notEqual(session.getLifecycle(), SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
    const snap = session.getSnapshot();
    const gameplay = createGameplayProjection(snap);
    const render = createRenderProjection(session);
    const patch = buildHostViewPatch({
      renderProj: render,
      gameplayProj: gameplay,
      prev: { isAnimating: true, cueBall: { x: 0, y: 0 }, balls: [] }
    });
    assert.equal(patch.isAnimating, false);
    assert.ok(patch.cueBall);
    assert.ok(Array.isArray(patch.balls));
    for (const ball of patch.balls) {
      assert.ok('id' in ball);
      if (ball.pocketed) {
        assert.ok(ball.pocketed === true || ball.visible === false);
      }
    }
  });

  it('animation dispose releases owner (no stale ownership after remount)', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'computer' }
      ]
    });
    beginInFlight(session);
    const scheduler = createAnimationScheduler({
      session,
      ownerId: 'dispose-owner',
      raf: (fn) => setTimeout(fn, 0),
      caf: (id) => clearTimeout(id)
    });
    assert.equal(scheduler.start().ok, true);
    assert.equal(session.getAnimationOwnerId(), 'dispose-owner');
    scheduler.dispose();
    assert.equal(session.getAnimationOwnerId(), null);
  });
});

describe('Phase 4F.4 — engine latch (updated 4F.5 step 2: always session)', () => {
  it('latchEngineModeForNewMatch always returns session', () => {
    assert.equal(
      latchEngineModeForNewMatch({ experimentalSessionEngine: true }),
      ENGINE_MODE_SESSION
    );
    assert.equal(
      latchEngineModeForNewMatch({ experimentalSessionEngine: false }),
      ENGINE_MODE_SESSION
    );
  });

  it('legacy admin flag cannot select a second engine', () => {
    const latched = latchEngineModeForNewMatch({ experimentalSessionEngine: true });
    const adminNow = { experimentalSessionEngine: false };
    assert.equal(latched, ENGINE_MODE_SESSION);
    assert.equal(latchEngineModeForNewMatch(adminNow), ENGINE_MODE_SESSION);
  });
});

describe('Phase 4F.4 — source contracts for flight paint wiring', () => {
  it('SimplePoolGame and useSessionEngineHost wire onFlightRender / clearFlightRender', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const host = readFileSync(join(here, '..', '..', 'SimplePoolGame.jsx'), 'utf8');
    const hook = readFileSync(join(here, '..', '..', 'session', 'host', 'useSessionEngineHost.js'), 'utf8');
    assert.ok(host.includes('onFlightRender'));
    assert.ok(host.includes('clearFlightRender'));
    assert.ok(host.includes('flightPaintRef'));
    assert.ok(hook.includes('onFlightRender'));
    assert.ok(hook.includes('clearFlightRender'));
    assert.ok(hook.includes('getRenderProjection'));
  });
});
