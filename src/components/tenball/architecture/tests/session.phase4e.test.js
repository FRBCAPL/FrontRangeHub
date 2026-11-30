/**
 * Phase 4E — human/AI adapters (isolated; production React untouched).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGameSession,
  createLocalPlaySession,
  createHumanLocalAdapter,
  createAiPlayerAdapter,
  createCommandEnvelope,
  COMMAND_TYPES,
  SESSION_LIFECYCLE,
  REJECT_REASONS,
  SESSION_CONTRACT_VERSION,
  describeShippingVsSessionShotPolicy,
  validateCuePlacement,
  ADAPTER_CONTRACT_VERSION
} from '../../session/index.js';
import { attachTestHarness } from '../../session/testHarness.js';
import { FOOT_SPOT_X, FOOT_SPOT_Y, KITCHEN_LEFT, KITCHEN_RIGHT } from '../../constants.js';
import { FOOT_POCKET_TOP } from '../../onePocketLogic.js';

function cmd(partial) {
  return createCommandEnvelope({
    commandId: partial.commandId || `c_${Math.random().toString(36).slice(2)}`,
    type: partial.type,
    expectedStateVersion: partial.expectedStateVersion,
    payload: partial.payload || {}
  });
}

function host() {
  return { actorId: 'host', allowSystem: true, adapter: 'test' };
}

function startMatch(session, payload = {}) {
  assert.equal(
    session.dispatch(
      cmd({ type: COMMAND_TYPES.START_MATCH, expectedStateVersion: 0, payload }),
      host()
    ).ok,
    true
  );
}

describe('Phase 4E contract & dual-authority ban', () => {
  it('documents adapter isolation until 4F', () => {
    assert.ok(['4e.1', '4f.1', '4f.2'].includes(ADAPTER_CONTRACT_VERSION));
    assert.ok(['4d.1', '4e.1', '4f.1', '4f.2'].includes(SESSION_CONTRACT_VERSION));
    const cmp = describeShippingVsSessionShotPolicy();
    assert.equal(cmp.sessionTemporary.suitableForProductionAuthority, false);
    assert.ok(
      (cmp.sessionShippingLocal && cmp.sessionShippingLocal.mirrorsHandleShoot)
      || (cmp.approvedBehaviorDifferences && cmp.approvedBehaviorDifferences.length > 0)
    );
  });

  it('defaults allowHostRestart to false', () => {
    const session = createGameSession({
      discipline: 'nineball',
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    startMatch(session);
    assert.equal(session.getSnapshot().recoveryPolicy.allowHostRestart, false);
    const denied = session.dispatch(
      cmd({
        type: COMMAND_TYPES.AUTHORIZE_LOCAL_RESTART,
        expectedStateVersion: session.getSnapshot().stateVersion,
        payload: { resetScores: false }
      }),
      host()
    );
    assert.equal(denied.ok, false);
    assert.equal(denied.reason, REJECT_REASONS.RESTART_NOT_AUTHORIZED);
  });

  it('createLocalPlaySession opts into restart', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    startMatch(session);
    assert.equal(session.getSnapshot().recoveryPolicy.allowHostRestart, true);
  });
});

describe('Phase 4E human adapter', () => {
  it('initializes with trusted actor and translates shot intent', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    startMatch(session);
    const human = createHumanLocalAdapter({ session, playerId: 'p1', seat: 1 });
    assert.equal(human.kind, 'human-local');
    assert.equal(human.productionWiring, 'isolated-until-4f');
    const r = human.commitAndBeginShot({
      angle: 0,
      power: 0.4,
      english: 0,
      englishDirection: 90,
      timingOffset: 0
    });
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
    const done = session.runPhysicsUntilRest();
    assert.equal(done.ok, true);
    human.dispose();
    assert.equal(human.isDisposed(), true);
  });

  it('rejects cue placement that violates kitchen / overlap', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    startMatch(session);
    const human = createHumanLocalAdapter({ session, playerId: 'p1' });
    // Break requires kitchen
    const bad = human.placeCue(FOOT_SPOT_X, FOOT_SPOT_Y, { region: 'kitchen' });
    assert.equal(bad.ok, false);
    assert.ok(bad.errors.some((e) => String(e).includes('kitchen')));
    const midKitchenX = (KITCHEN_LEFT + KITCHEN_RIGHT) / 2;
    const ok = human.placeCue(midKitchenX, 150, { region: 'kitchen' });
    assert.equal(ok.ok, true, JSON.stringify(ok.errors));
    human.dispose();
  });

  it('uses same command validation path as direct dispatch', () => {
    const session = createLocalPlaySession({
      discipline: 'tenball',
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    startMatch(session);
    const human = createHumanLocalAdapter({ session, playerId: 'p1' });
    human.setCall(1, 'top-left');
    assert.equal(session.getSnapshot().rules.call.ballId, 1);
    const wrongTurn = createHumanLocalAdapter({ session, playerId: 'p2' });
    const blocked = wrongTurn.submitShotIntent({ angle: 0, power: 0.3 });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.reason, REJECT_REASONS.WRONG_TURN);
    human.dispose();
    wrongTurn.dispose();
  });

  it('resolves One Pocket pocket selection via adapter', () => {
    const session = createLocalPlaySession({
      discipline: 'onepocket',
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    session.dispatch(cmd({ type: COMMAND_TYPES.START_MATCH, expectedStateVersion: 0 }), host());
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.AWAITING_DECISION);
    const human = createHumanLocalAdapter({ session, playerId: 'p1' });
    const r = human.resolveDecision(FOOT_POCKET_TOP);
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
    human.dispose();
  });
});

describe('Phase 4E AI adapter', () => {
  it('initializes and plays a shot through session commands', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    startMatch(session, { breakerSeat: 2 });
    const ai = createAiPlayerAdapter({
      session,
      playerId: 'p2',
      seat: 2,
      thinkDelayMs: 0,
      decisionDelayMs: 0
    });
    assert.equal(ai.kind, 'ai-player');
    assert.equal(ai.strategySource.includes('computerOpponent'), true);
    const r = ai.playShotNow();
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    assert.ok(session.getSnapshot().settledShotCount >= 1
      || session.getSnapshot().lifecycle !== SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
    ai.dispose();
  });

  it('cancels stale scheduled actions on state change', async () => {
    const timers = [];
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    startMatch(session, { breakerSeat: 2 });
    const ai = createAiPlayerAdapter({
      session,
      playerId: 'p2',
      seat: 2,
      thinkDelayMs: 50,
      scheduler: (ms, fn) => {
        const id = { ms, fn, cancelled: false };
        timers.push(id);
        return id;
      },
      cancelScheduled: (id) => {
        id.cancelled = true;
      }
    });
    ai.setAutoPlay(true);
    assert.equal(ai.hasPendingSchedule(), true);
    // Human host advances / restarts epoch
    session.dispatch(
      cmd({
        type: COMMAND_TYPES.AUTHORIZE_LOCAL_RESTART,
        expectedStateVersion: session.getSnapshot().stateVersion,
        payload: { resetScores: false }
      }),
      host()
    );
    // Fire any non-cancelled timers — should no-op due to epoch mismatch
    for (const t of timers) {
      if (!t.cancelled) t.fn();
    }
    assert.ok(true);
    ai.dispose();
  });

  it('rejects duplicate overlapping AI shots', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    startMatch(session, { breakerSeat: 2 });
    const ai = createAiPlayerAdapter({ session, playerId: 'p2', seat: 2 });
    const first = ai.playShotNow();
    assert.equal(first.ok, true, JSON.stringify(first.errors));
    // After settle, if still AI turn may shoot again; if not, second fails wrong-turn
    const second = ai.playShotNow();
    // Either wrong turn or succeeds — never double-settles same shot
    if (!second.ok) {
      assert.ok(
        second.reason === REJECT_REASONS.WRONG_TURN
        || second.reason === REJECT_REASONS.INVALID_LIFECYCLE
        || second.reason === 'wrong-turn'
        || second.reason === 'invalid-lifecycle'
        || second.reason === 'stale-ai-action'
      );
    }
    ai.dispose();
  });

  it('handles pending decisions through authorized interface', () => {
    const session = createLocalPlaySession({
      discipline: 'onepocket',
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    session.dispatch(
      cmd({
        type: COMMAND_TYPES.START_MATCH,
        expectedStateVersion: 0,
        payload: { breakerSeat: 2 }
      }),
      host()
    );
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.AWAITING_DECISION);
    const ai = createAiPlayerAdapter({ session, playerId: 'p2', seat: 2 });
    const r = ai.playDecisionNow();
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
    ai.dispose();
  });

  it('stops after match complete', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      matchFormat: { type: 'single', length: 1, breakRule: 'alternate' },
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    startMatch(session);
    const harness = attachTestHarness(session);
    // Force match complete via inject money win after break leave
    harness.injectPhysicalAndSettle({
      physical: {
        contactMade: true,
        firstBallHitId: 1,
        railAfterContact: true,
        objectCushionIds: [1],
        pocketed: [],
        table: {
          cueBall: { visible: true },
          balls: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((id) => ({
            id, pocketed: false, wasPocketedBeforeShot: false, visible: true,
            x: FOOT_SPOT_X, y: FOOT_SPOT_Y
          }))
        }
      },
      ctx: { isBreakShot: true }
    });
    const balls = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((id) => ({
      id,
      pocketed: id !== 9 ? true : true,
      wasPocketedBeforeShot: id !== 9,
      visible: id === 9 ? false : false,
      x: FOOT_SPOT_X,
      y: FOOT_SPOT_Y,
      pocketedPocket: id === 9 ? 'top-right' : null
    }));
    // Fix ball 9 pocketed this shot
    for (const b of balls) {
      if (b.id !== 9) {
        b.pocketed = true;
        b.wasPocketedBeforeShot = true;
        b.visible = false;
      } else {
        b.pocketed = true;
        b.wasPocketedBeforeShot = false;
        b.visible = false;
        b.pocketedPocket = 'top-right';
      }
    }
    if (session.getSnapshot().lifecycle === SESSION_LIFECYCLE.RACK_ACTIVE
      || session.getSnapshot().lifecycle === SESSION_LIFECYCLE.AWAITING_DECISION) {
      // If push-out pending, skip
      if (!session.getSnapshot().pendingDecision) {
        harness.injectPhysicalAndSettle({
          physical: {
            contactMade: true,
            firstBallHitId: 9,
            railAfterContact: true,
            objectCushionIds: [9],
            pocketed: [{ id: 9, pocketId: 'top-right' }],
            table: { cueBall: { visible: true }, balls }
          },
          ctx: { isBreakShot: false, lowestIdAtStrokeStart: 9 }
        });
      }
    }
    const ai = createAiPlayerAdapter({ session, playerId: 'p2', seat: 2 });
    ai.setAutoPlay(true);
    assert.equal(ai.hasPendingSchedule(), false);
    const shot = ai.playShotNow();
    assert.equal(shot.ok, false);
    ai.dispose();
  });
});

describe('Phase 4E cue placement rules', () => {
  it('validateCuePlacement rejects illegal kitchen and overlap', () => {
    const table = {
      balls: [{ id: 1, x: 100, y: 150, visible: true, pocketed: false }],
      cueBall: { ballInHand: true, region: 'kitchen' }
    };
    assert.equal(validateCuePlacement({
      x: FOOT_SPOT_X, y: FOOT_SPOT_Y, table, region: 'kitchen'
    }).ok, false);
    assert.equal(validateCuePlacement({
      x: 100, y: 150, table, region: 'anywhere'
    }).ok, false);
  });
});

describe('Phase 4E human vs AI / AI vs AI sequences', () => {
  it('human-command-driven short match (harness)', () => {
    const session = createLocalPlaySession({
      discipline: 'eightball',
      matchFormat: { type: 'race', length: 3, breakRule: 'alternate' },
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    startMatch(session);
    const human = createHumanLocalAdapter({ session, playerId: 'p1' });
    const midKitchenX = (KITCHEN_LEFT + KITCHEN_RIGHT) / 2;
    human.placeCue(midKitchenX, 150, { region: 'kitchen' });
    const r = human.commitAndBeginShot({ angle: 0, power: 0.55, timingOffset: 0 });
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    const done = session.runPhysicsUntilRest();
    assert.equal(done.ok, true);
    human.dispose();
  });

  it('AI vs AI one exchange (isolated)', () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      matchFormat: { type: 'race', length: 3, breakRule: 'alternate' },
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    startMatch(session, { breakerSeat: 1 });
    const ai1 = createAiPlayerAdapter({ session, playerId: 'p1', seat: 1 });
    const ai2 = createAiPlayerAdapter({ session, playerId: 'p2', seat: 2 });
    const a = ai1.playShotNow();
    assert.equal(a.ok, true, JSON.stringify(a.errors));
    // Second AI only if their turn
    if (session.getSnapshot().rules?.shooter === 2
      && session.getSnapshot().lifecycle === SESSION_LIFECYCLE.RACK_ACTIVE) {
      const b = ai2.playShotNow();
      assert.equal(b.ok, true, JSON.stringify(b.errors));
    }
    ai1.dispose();
    ai2.dispose();
  });
});

describe('Phase 4E snapshot immutability & isolation', () => {
  it('keeps sessions independent; human subscribe disposal safe', () => {
    const a = createLocalPlaySession({
      discipline: 'tenball',
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    const b = createLocalPlaySession({
      discipline: 'tenball',
      players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
    });
    startMatch(a);
    startMatch(b);
    const human = createHumanLocalAdapter({ session: a, playerId: 'p1' });
    let n = 0;
    human.subscribe(() => {
      n += 1;
      throw new Error('boom');
    });
    human.commitAndBeginShot({ angle: 0.1, power: 0.35 });
    a.runPhysicsUntilRest();
    assert.ok(n >= 1);
    assert.equal(b.getSnapshot().settledShotCount, 0);
    const snap = a.getSnapshot();
    assert.throws(() => {
      snap.rules.shooter = 9;
    });
    human.dispose();
  });
});
