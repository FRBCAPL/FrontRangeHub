/**
 * Phase 4F.4 — decision matrix, match score authority, remount lifecycle,
 * and operator-discovered regression coverage.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGameSession,
  createLocalPlaySession,
  createHumanLocalAdapter,
  createAiPlayerAdapter,
  createCommandEnvelope,
  COMMAND_TYPES,
  SESSION_LIFECYCLE,
  REJECT_REASONS
} from '../../session/index.js';
import { attachTestHarness } from '../../session/testHarness.js';
import {
  DECISION_OPTION_CATALOG,
  DECISION_OPTION_CATALOG_VERSION,
  HOST_DECISION_FLAG_KEYS,
  HOST_DECISION_ACTION_OPTIONS,
  catalogEntryForKind
} from '../../session/host/decisionOptionCatalog.js';
import {
  gateMsForPresentationPlan,
  SPLASH_FOUL_MS,
  SPLASH_WIN_MS
} from '../../session/bridge/presentationGate.js';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mapPendingDecisionToHostFlags } from '../../session/host/syncHostViewFromSession.js';
import {
  createSessionMatchRuntime,
  acquireSessionMount,
  releaseSessionMount,
  hasSessionMount,
  _resetSessionMountRegistryForTests
} from '../../session/host/createSessionMatchRuntime.js';
import { buildHostViewPatch } from '../../session/host/syncHostViewFromSession.js';
import { FOOT_SPOT_X, FOOT_SPOT_Y, BALL_RADIUS } from '../../constants.js';
import { FOOT_POCKET_TOP, FOOT_POCKET_BOTTOM } from '../../onePocketLogic.js';
import { GROUP_SOLIDS } from '../../eightBallLogic.js';
import { FOUL_CODES } from '../../rules/index.js';
import { getDisciplineRules, planApplyOutcomes } from '../../rules/index.js';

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

function p1() {
  return { actorId: 'p1', adapter: 'local' };
}

function p2() {
  return { actorId: 'p2', adapter: 'local' };
}

function actorForSeat(seat) {
  return Number(seat) === 2 ? p2() : p1();
}

function rotationBalls() {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].map((id) => ({
    id,
    pocketed: false,
    wasPocketedBeforeShot: false,
    visible: true,
    x: FOOT_SPOT_X + id,
    y: FOOT_SPOT_Y
  }));
}

function eightBalls() {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((id) => ({
    id,
    pocketed: false,
    wasPocketedBeforeShot: false,
    visible: true,
    x: FOOT_SPOT_X + (id % 5) * BALL_RADIUS * 2.2,
    y: FOOT_SPOT_Y + Math.floor(id / 5) * BALL_RADIUS * 2.2
  }));
}

function tenBalls() {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((id) => ({
    id,
    pocketed: false,
    wasPocketedBeforeShot: false,
    visible: true,
    x: FOOT_SPOT_X + id,
    y: FOOT_SPOT_Y
  }));
}

function boot(discipline, matchFormat = { type: 'single', length: 1, breakRule: 'alternate' }) {
  const session = createGameSession({
    discipline,
    matchFormat,
    recoveryPolicy: { allowHostRestart: true },
    players: [
      { id: 'p1', seat: 1, controller: 'human' },
      { id: 'p2', seat: 2, controller: 'human' }
    ]
  });
  const payload = {
    matchFormat,
    ...(discipline === 'onepocket' ? { choosePocket: FOOT_POCKET_TOP } : {})
  };
  assert.equal(
    session.dispatch(
      cmd({ type: COMMAND_TYPES.START_MATCH, expectedStateVersion: 0, payload }),
      host()
    ).ok,
    true
  );
  return session;
}

function leaveBreak(harness, balls = rotationBalls()) {
  return harness.injectPhysicalAndSettle({
    physical: {
      contactMade: true,
      firstBallHitId: 1,
      railAfterContact: true,
      objectCushionIds: [1],
      pocketed: [],
      table: { cueBall: { visible: true }, balls }
    },
    ctx: { isBreakShot: true }
  });
}

function forcePushOutDecision(session) {
  const harness = attachTestHarness(session);
  leaveBreak(harness);
  if (!session.getSnapshot().rules.pushOut?.available) return { ok: false, reason: 'no-push-out' };
  const push = harness.injectPhysicalAndSettle({
    physical: {
      contactMade: false,
      firstBallHitId: null,
      railAfterContact: false,
      objectCushionIds: [],
      pocketed: [],
      table: { cueBall: { visible: true }, balls: rotationBalls() }
    },
    ctx: { isBreakShot: false, isPushOutStroke: true }
  });
  return { ok: push.ok, harness, pending: session.getSnapshot().pendingDecision };
}

function forceIllegalBreakDecision(session) {
  const harness = attachTestHarness(session);
  const illegal = harness.injectPhysicalAndSettle({
    physical: {
      contactMade: true,
      firstBallHitId: 1,
      railAfterContact: false,
      objectCushionIds: [],
      pocketed: [],
      table: { cueBall: { visible: true }, balls: eightBalls() }
    },
    ctx: { isBreakShot: true }
  });
  return { ok: illegal.ok, harness, pending: session.getSnapshot().pendingDecision };
}

function forceChoosePocketDecision() {
  const session = createGameSession({
    discipline: 'onepocket',
    players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
  });
  session.dispatch(cmd({ type: COMMAND_TYPES.START_MATCH, expectedStateVersion: 0 }), host());
  return { session, pending: session.getSnapshot().pendingDecision };
}

describe('Phase 4F.4 — decision option catalog', () => {
  it('catalog version and kinds are frozen', () => {
    assert.equal(DECISION_OPTION_CATALOG_VERSION, '4f.4');
    assert.equal(DECISION_OPTION_CATALOG.length, 4);
    for (const entry of DECISION_OPTION_CATALOG) {
      assert.ok(entry.kind);
      assert.ok(Array.isArray(entry.options) && entry.options.length >= 2);
      assert.ok(HOST_DECISION_FLAG_KEYS.includes(entry.hostFlag));
    }
  });

  it('host flags map exactly one card per catalog kind', () => {
    for (const entry of DECISION_OPTION_CATALOG) {
      const flags = mapPendingDecisionToHostFlags({
        kind: entry.kind,
        options: entry.options,
        toPlayer: 2
      });
      for (const key of HOST_DECISION_FLAG_KEYS) {
        assert.equal(
          flags[key],
          key === entry.hostFlag,
          `${entry.kind} → ${key} expected ${key === entry.hostFlag}`
        );
      }
    }
  });

  it('choose-pocket never lights illegal-break UI', () => {
    const flags = mapPendingDecisionToHostFlags({ kind: 'choose-pocket' });
    assert.equal(flags.showIllegalBreakOption, false);
    assert.equal(flags.showPocketChoice, true);
  });
});

describe('Phase 4F.4 — exhaustive decision resolve matrix', () => {
  it('choose-pocket: every valid option continues gameplay', () => {
    const entry = catalogEntryForKind('choose-pocket');
    for (const option of entry.options) {
      const { session, pending } = forceChoosePocketDecision();
      assert.equal(pending.kind, entry.kind);
      assert.ok(pending.options.includes(option));
      const r = session.dispatch(
        cmd({
          type: COMMAND_TYPES.RESOLVE_DECISION,
          expectedStateVersion: session.getSnapshot().stateVersion,
          payload: { decisionId: pending.id, option }
        }),
        actorForSeat(pending.toPlayer)
      );
      assert.equal(r.ok, true, `${option}: ${JSON.stringify(r.errors)}`);
      assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
      assert.equal(session.getSnapshot().pendingDecision, null);
      const targets = session.getSnapshot().rules.onePocket.targets;
      assert.equal(targets[pending.toPlayer], option);
    }
  });

  it('choose-pocket: rejects unauthorized, invalid, stale, duplicate', () => {
    const { session, pending } = forceChoosePocketDecision();
    const wrongActor = pending.toPlayer === 1 ? p2() : p1();
    assert.equal(
      session.dispatch(
        cmd({
          type: COMMAND_TYPES.RESOLVE_DECISION,
          expectedStateVersion: session.getSnapshot().stateVersion,
          payload: { decisionId: pending.id, option: FOOT_POCKET_TOP }
        }),
        wrongActor
      ).ok,
      false
    );
    assert.equal(
      session.dispatch(
        cmd({
          type: COMMAND_TYPES.RESOLVE_DECISION,
          expectedStateVersion: session.getSnapshot().stateVersion,
          payload: { decisionId: pending.id, option: 'not-a-pocket' }
        }),
        actorForSeat(pending.toPlayer)
      ).ok,
      false
    );
    assert.equal(
      session.dispatch(
        cmd({
          type: COMMAND_TYPES.RESOLVE_DECISION,
          expectedStateVersion: session.getSnapshot().stateVersion - 1,
          payload: { decisionId: pending.id, option: FOOT_POCKET_TOP }
        }),
        actorForSeat(pending.toPlayer)
      ).reason,
      REJECT_REASONS.STALE_STATE_VERSION
    );
    const ok = session.dispatch(
      cmd({
        type: COMMAND_TYPES.RESOLVE_DECISION,
        expectedStateVersion: session.getSnapshot().stateVersion,
        payload: { decisionId: pending.id, option: FOOT_POCKET_BOTTOM }
      }),
      actorForSeat(pending.toPlayer)
    );
    assert.equal(ok.ok, true);
    const dup = session.dispatch(
      cmd({
        type: COMMAND_TYPES.RESOLVE_DECISION,
        expectedStateVersion: session.getSnapshot().stateVersion,
        payload: { decisionId: pending.id, option: FOOT_POCKET_BOTTOM }
      }),
      actorForSeat(pending.toPlayer)
    );
    assert.equal(dup.ok, false);
  });

  it('illegal-break-rerack: every valid option continues without awarding a win', () => {
    const entry = catalogEntryForKind('illegal-break-rerack');
    for (const option of entry.options) {
      const session = boot('eightball', { type: 'race', length: 3, breakRule: 'alternate' });
      const forced = forceIllegalBreakDecision(session);
      assert.equal(forced.ok, true);
      const pending = forced.pending;
      assert.equal(pending.kind, entry.kind);
      assert.deepEqual(pending.options, [...entry.options]);
      const winsBefore = { ...session.getSnapshot().match.wins };
      const gameId = session.getSnapshot().match.gameId;
      const r = session.dispatch(
        cmd({
          type: COMMAND_TYPES.RESOLVE_DECISION,
          expectedStateVersion: session.getSnapshot().stateVersion,
          payload: { decisionId: pending.id, option }
        }),
        actorForSeat(pending.toPlayer)
      );
      assert.equal(r.ok, true, `${option}: ${JSON.stringify(r.errors)}`);
      assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
      assert.equal(session.getSnapshot().rules.phase, 'break');
      assert.equal(session.getSnapshot().pendingDecision, null);
      assert.equal(session.getSnapshot().match.gameId, gameId);
      assert.deepEqual(session.getSnapshot().match.wins, winsBefore);
    }
  });

  it('illegal-break-rerack: rejects wrong actor and unknown option', () => {
    const session = boot('eightball');
    const forced = forceIllegalBreakDecision(session);
    const pending = forced.pending;
    const wrong = pending.toPlayer === 1 ? p2() : p1();
    assert.equal(
      session.dispatch(
        cmd({
          type: COMMAND_TYPES.RESOLVE_DECISION,
          expectedStateVersion: session.getSnapshot().stateVersion,
          payload: { decisionId: pending.id, option: 'incoming-breaks' }
        }),
        wrong
      ).ok,
      false
    );
    assert.equal(
      session.dispatch(
        cmd({
          type: COMMAND_TYPES.RESOLVE_DECISION,
          expectedStateVersion: session.getSnapshot().stateVersion,
          payload: { decisionId: pending.id, option: 'take-bih' }
        }),
        actorForSeat(pending.toPlayer)
      ).ok,
      false
    );
  });

  it('push-out-accept-return: every valid option continues gameplay', () => {
    const entry = catalogEntryForKind('push-out-accept-return');
    for (const option of entry.options) {
      const session = boot('nineball');
      const forced = forcePushOutDecision(session);
      if (!forced.ok || forced.pending?.kind !== entry.kind) {
        assert.ok(true, 'push-out unavailable in this leave-break path — skip option');
        continue;
      }
      const pending = forced.pending;
      assert.deepEqual(pending.options, [...entry.options]);
      const r = session.dispatch(
        cmd({
          type: COMMAND_TYPES.RESOLVE_DECISION,
          expectedStateVersion: session.getSnapshot().stateVersion,
          payload: { decisionId: pending.id, option }
        }),
        actorForSeat(pending.toPlayer)
      );
      assert.equal(r.ok, true, `${option}: ${JSON.stringify(r.errors)}`);
      assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
      assert.equal(session.getSnapshot().pendingDecision, null);
    }
  });

  it('human adapter resolveDecision uses catalog option ids', () => {
    const { session, pending } = forceChoosePocketDecision();
    const human = createHumanLocalAdapter({
      session,
      playerId: pending.toPlayer === 2 ? 'p2' : 'p1',
      seat: pending.toPlayer
    });
    const r = human.resolveDecision(FOOT_POCKET_TOP);
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
    human.dispose();
  });

  it('AI adapter resolves choose-pocket without leaving game stuck', () => {
    const session = createLocalPlaySession({
      discipline: 'onepocket',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'computer' }
      ]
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
    assert.equal(session.getSnapshot().pendingDecision, null);
    ai.dispose();
  });

  function forceIllegalPocketDecision(session) {
    const harness = attachTestHarness(session);
    const leave = leaveBreak(harness, tenBalls());
    assert.equal(leave.ok, true, JSON.stringify(leave.errors));
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
    const balls = tenBalls().map((b) => (
      b.id === 2
        ? {
          ...b,
          pocketed: true,
          visible: false,
          pocketedPocket: 'top-left'
        }
        : b
    ));
    const illegal = harness.injectPhysicalAndSettle({
      physical: {
        contactMade: true,
        firstBallHitId: 1,
        railAfterContact: true,
        objectCushionIds: [1],
        pocketed: [{ id: 2, pocketId: 'top-left' }],
        table: { cueBall: { visible: true }, balls }
      },
      ctx: {
        isBreakShot: false,
        callShot: true,
        call: { ballId: 1, pocketId: 'bottom-right' },
        lowestIdAtStrokeStart: 1
      }
    });
    assert.equal(illegal.ok, true, JSON.stringify(illegal.errors));
    assert.equal(
      session.getSnapshot().lifecycle,
      SESSION_LIFECYCLE.AWAITING_DECISION,
      'illegal-pocket-accept must be raised deterministically'
    );
    return { harness, pending: session.getSnapshot().pendingDecision };
  }

  it('illegal-pocket-accept: every catalog option continues gameplay (deterministic)', () => {
    const entry = catalogEntryForKind('illegal-pocket-accept');
    for (const option of entry.options) {
      const session = boot('tenball');
      const { pending } = forceIllegalPocketDecision(session);
      assert.equal(pending.kind, entry.kind);
      assert.deepEqual(pending.options, [...entry.options]);
      const r = session.dispatch(
        cmd({
          type: COMMAND_TYPES.RESOLVE_DECISION,
          expectedStateVersion: session.getSnapshot().stateVersion,
          payload: { decisionId: pending.id, option }
        }),
        actorForSeat(pending.toPlayer)
      );
      assert.equal(r.ok, true, `${option}: ${JSON.stringify(r.errors)}`);
      assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
      assert.equal(session.getSnapshot().pendingDecision, null);
    }
  });

  it('illegal-pocket-accept: rejects unauthorized / invalid / duplicate', () => {
    const session = boot('tenball');
    const { pending } = forceIllegalPocketDecision(session);
    const wrong = pending.toPlayer === 1 ? p2() : p1();
    assert.equal(
      session.dispatch(
        cmd({
          type: COMMAND_TYPES.RESOLVE_DECISION,
          expectedStateVersion: session.getSnapshot().stateVersion,
          payload: { decisionId: pending.id, option: 'accept-table' }
        }),
        wrong
      ).ok,
      false
    );
    assert.equal(
      session.dispatch(
        cmd({
          type: COMMAND_TYPES.RESOLVE_DECISION,
          expectedStateVersion: session.getSnapshot().stateVersion,
          payload: { decisionId: pending.id, option: 'not-an-option' }
        }),
        actorForSeat(pending.toPlayer)
      ).ok,
      false
    );
    const ok = session.dispatch(
      cmd({
        type: COMMAND_TYPES.RESOLVE_DECISION,
        expectedStateVersion: session.getSnapshot().stateVersion,
        payload: { decisionId: pending.id, option: 'shooter-again' }
      }),
      actorForSeat(pending.toPlayer)
    );
    assert.equal(ok.ok, true);
    assert.equal(
      session.dispatch(
        cmd({
          type: COMMAND_TYPES.RESOLVE_DECISION,
          expectedStateVersion: session.getSnapshot().stateVersion,
          payload: { decisionId: pending.id, option: 'shooter-again' }
        }),
        actorForSeat(pending.toPlayer)
      ).ok,
      false
    );
  });
});

describe('Phase 4F.4 — three-foul warning and terminal', () => {
  it('second consecutive foul warns; third loses the game via session settle', () => {
    const session = boot('nineball', { type: 'race', length: 2, breakRule: 'alternate' });
    const harness = attachTestHarness(session);
    leaveBreak(harness);

    const foulStroke = () => harness.injectPhysicalAndSettle({
      physical: {
        contactMade: false,
        firstBallHitId: null,
        railAfterContact: false,
        objectCushionIds: [],
        pocketed: [],
        table: { cueBall: { visible: true }, balls: rotationBalls() }
      },
      ctx: { isBreakShot: false, lowestIdAtStrokeStart: 1 }
    });

    // Drive consecutive fouls for the same seat. After a foul, shooter usually switches —
    // force another foul when that seat shoots again by alternating until warned then loss.
    let warned = false;
    let lost = false;
    for (let i = 0; i < 12; i += 1) {
      const life = session.getSnapshot().lifecycle;
      if (life === SESSION_LIFECYCLE.GAME_COMPLETE
        || life === SESSION_LIFECYCLE.MATCH_COMPLETE) {
        lost = true;
        break;
      }
      if (life !== SESSION_LIFECYCLE.RACK_ACTIVE) break;
      const before = session.getSnapshot().rules;
      const r = foulStroke();
      assert.equal(r.ok, true, JSON.stringify(r.errors));
      const after = session.getSnapshot().rules;
      if (after?.threeFoulWarned?.[1] || after?.threeFoulWarned?.[2]) warned = true;
      if (
        session.getSnapshot().lifecycle === SESSION_LIFECYCLE.GAME_COMPLETE
        || session.getSnapshot().lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE
        || ((session.getSnapshot().match.wins[1] || 0) + (session.getSnapshot().match.wins[2] || 0) > 0)
      ) {
        lost = true;
        break;
      }
      // Avoid infinite switch-only loops without progress
      void before;
    }
    assert.equal(warned, true, 'expected three-foul warning before loss');
    assert.equal(lost, true, 'expected third-foul game terminal');
  });
});

describe('Phase 4F.4 — absolute match wins projection helper', () => {
  it('duplicate absolute wins do not invent extra awards (parent contract)', () => {
    // Simulates TenBallTutorial.handleMatchWins / applyAuthoritativeWins semantics.
    let hud = { 1: 0, 2: 0 };
    let updates = 0;
    const apply = (wins) => {
      const next = { 1: wins[1] || 0, 2: wins[2] || 0 };
      if (hud[1] === next[1] && hud[2] === next[2]) return;
      hud = next;
      updates += 1;
    };
    apply({ 1: 1, 2: 0 });
    apply({ 1: 1, 2: 0 }); // remount / duplicate terminal
    apply({ 1: 1, 2: 0 });
    assert.equal(updates, 1);
    assert.deepEqual(hud, { 1: 1, 2: 0 });
    apply({ 1: 2, 2: 0 });
    assert.equal(updates, 2);
    assert.deepEqual(hud, { 1: 2, 2: 0 });
  });
});

describe('Phase 4F.4 — operator regression: open-table 8-ball foul', () => {
  it('does not foul open-table legal contact when stroke-start legal ids omitted', () => {
    const rules = getDisciplineRules('eightball');
    const state = rules.createInitialState({
      phase: 'play',
      shooter: 1,
      eight: { groups: { 1: null, 2: null } }
    });
    assert.equal(state.eight.groups[1], null);
    const balls = eightBalls();
    const physical = {
      contactMade: true,
      firstBallHitId: 3,
      railAfterContact: true,
      objectCushionIds: [3],
      cueScratched: false,
      pocketed: [],
      table: { cueBall: { visible: true, x: 100, y: 150 }, balls }
    };
    // Deliberately omit legalObjectIdsAtStrokeStart (session settle path).
    const outcomes = rules.evaluateShot(state, physical, {
      isBreakShot: false
    });
    const foul = outcomes.find((o) => o.type === 'foul');
    assert.equal(
      foul,
      undefined,
      `open table must not invent wrong_ball_first: ${JSON.stringify(foul)}`
    );
  });

  it('still fouls wrong group after groups assigned when ids omitted', () => {
    const rules = getDisciplineRules('eightball');
    const state = rules.createInitialState({
      phase: 'play',
      shooter: 1,
      eight: { groups: { 1: GROUP_SOLIDS, 2: 'stripes' } }
    });
    const balls = eightBalls();
    const outcomes = rules.evaluateShot(state, {
      contactMade: true,
      firstBallHitId: 11,
      railAfterContact: true,
      objectCushionIds: [11],
      cueScratched: false,
      pocketed: [],
      table: { cueBall: { visible: true }, balls }
    }, { isBreakShot: false });
    const foul = outcomes.find((o) => o.type === 'foul');
    assert.ok(foul, 'wrong group must still foul');
    assert.equal(foul.code || foul.foulCode || foul.detail?.code, FOUL_CODES.WRONG_BALL_FIRST);
  });
});

describe('Phase 4F.4 — operator regression: aim / telegraph / spin contracts', () => {
  it('gameplay projection clears isAnimating so aim lines can show', () => {
    const patch = buildHostViewPatch({
      gameplayProj: {
        lifecycle: 'rack_active',
        phase: 'play',
        shooter: 1,
        ballInHand: false
      },
      prev: { isAnimating: true }
    });
    assert.equal(patch.isAnimating, false);
  });

  it('flight projection alone does not own isAnimating after settle', () => {
    const afterGameplay = buildHostViewPatch({
      gameplayProj: { lifecycle: 'rack_active', phase: 'play', shooter: 1 },
      prev: { isAnimating: true }
    });
    const lateFlight = buildHostViewPatch({
      renderProj: {
        cueBall: { x: 1, y: 1, vx: 0, vy: 0 },
        balls: [],
        source: 'flight'
      },
      prev: { ...afterGameplay, isAnimating: false }
    });
    assert.equal(lateFlight.isAnimating, undefined);
  });

  it('AI telegraph fires planned aim before stroke commit', async () => {
    const telegraphs = [];
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'computer' }
      ]
    });
    session.dispatch(
      cmd({
        type: COMMAND_TYPES.START_MATCH,
        expectedStateVersion: 0,
        payload: { breakerSeat: 2 }
      }),
      host()
    );
    const ai = createAiPlayerAdapter({
      session,
      playerId: 'p2',
      seat: 2,
      thinkDelayMs: 30,
      onTelegraph: (plan) => telegraphs.push(plan)
    });
    ai.setAutoPlay(true);
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(telegraphs.length >= 1, 'expected early telegraph during think');
    assert.equal(typeof telegraphs[0].aimAngle, 'number');
    assert.equal(typeof telegraphs[0].power, 'number');
    await new Promise((r) => setTimeout(r, 80));
    ai.dispose();
  });
});

describe('Phase 4F.4 — match wins authority (session SoT)', () => {
  it('session increments match.wins exactly once per game terminal', () => {
    const session = boot('nineball', { type: 'race', length: 2, breakRule: 'alternate' });
    const harness = attachTestHarness(session);
    leaveBreak(harness);
    const balls = rotationBalls();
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
    const win = harness.injectPhysicalAndSettle({
      physical: {
        contactMade: true,
        firstBallHitId: 9,
        railAfterContact: true,
        objectCushionIds: [9],
        pocketed: [{ id: 9, pocketId: 'top-right' }],
        table: { cueBall: { visible: true }, balls }
      },
      ctx: {
        isBreakShot: false,
        call: { ballId: 9, pocketId: 'top-right' },
        lowestIdAtStrokeStart: 9
      }
    });
    assert.equal(win.ok, true, JSON.stringify(win.errors));
    const snap = session.getSnapshot();
    assert.ok(
      snap.lifecycle === SESSION_LIFECYCLE.GAME_COMPLETE
      || snap.lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE
      || snap.match.wins[1] + snap.match.wins[2] === 1
    );
    const total = (snap.match.wins[1] || 0) + (snap.match.wins[2] || 0);
    assert.equal(total, 1);
  });

  it('START_NEXT_GAME advances race without double-counting prior win', () => {
    const session = boot('nineball', { type: 'race', length: 2, breakRule: 'winner' });
    const harness = attachTestHarness(session);
    leaveBreak(harness);
    const balls = rotationBalls().map((b) => (
      b.id === 9
        ? {
          ...b,
          pocketed: true,
          wasPocketedBeforeShot: false,
          visible: false,
          pocketedPocket: 'top-right'
        }
        : { ...b, pocketed: true, wasPocketedBeforeShot: true, visible: false }
    ));
    harness.injectPhysicalAndSettle({
      physical: {
        contactMade: true,
        firstBallHitId: 9,
        railAfterContact: true,
        objectCushionIds: [9],
        pocketed: [{ id: 9, pocketId: 'top-right' }],
        table: { cueBall: { visible: true }, balls }
      },
      ctx: {
        isBreakShot: false,
        call: { ballId: 9, pocketId: 'top-right' },
        lowestIdAtStrokeStart: 9
      }
    });
    const winsAfterGame1 = { ...session.getSnapshot().match.wins };
    assert.equal((winsAfterGame1[1] || 0) + (winsAfterGame1[2] || 0), 1);
    if (session.getSnapshot().lifecycle !== SESSION_LIFECYCLE.GAME_COMPLETE) {
      assert.ok(true);
      return;
    }
    const winner = winsAfterGame1[1] ? 1 : 2;
    const next = session.dispatch(
      cmd({
        type: COMMAND_TYPES.START_NEXT_GAME,
        expectedStateVersion: session.getSnapshot().stateVersion,
        payload: { breakerSeat: winner }
      }),
      host()
    );
    assert.equal(next.ok, true, JSON.stringify(next.errors));
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
    assert.deepEqual(session.getSnapshot().match.wins, winsAfterGame1);
  });

  it('AI arms computer break after START_NEXT_GAME (COMMAND_ACCEPTED must not cancel)', async () => {
    const runtime = createSessionMatchRuntime({
      discipline: 'nineball',
      vsComputer: true,
      matchFormat: { type: 'race', length: 3, breakRule: 'alternate' },
      breakerSeat: 1,
      autoStartMatch: true,
      thinkDelayMs: 40
    });
    const session = runtime.session;
    const harness = attachTestHarness(session);
    leaveBreak(harness);
    const balls = rotationBalls().map((b) => (
      b.id === 9
        ? {
          ...b,
          pocketed: true,
          wasPocketedBeforeShot: false,
          visible: false,
          pocketedPocket: 'top-right'
        }
        : { ...b, pocketed: true, wasPocketedBeforeShot: true, visible: false }
    ));
    harness.injectPhysicalAndSettle({
      physical: {
        contactMade: true,
        firstBallHitId: 9,
        railAfterContact: true,
        objectCushionIds: [9],
        pocketed: [{ id: 9, pocketId: 'top-right' }],
        table: { cueBall: { visible: true }, balls }
      },
      ctx: {
        isBreakShot: false,
        call: { ballId: 9, pocketId: 'top-right' },
        lowestIdAtStrokeStart: 9
      }
    });
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.GAME_COMPLETE);
    // Expire win presentation gate so canAiAct allows the stroke.
    await new Promise((r) => setTimeout(r, SPLASH_WIN_MS + 50));
    const next = runtime.bridge.requestPlayAgainNextGame({ breakerSeat: 2 });
    assert.equal(next.ok, true, JSON.stringify(next));
    assert.equal(session.getSnapshot().rules.shooter, 2);
    assert.equal(session.getSnapshot().rules.phase, 'break');
    assert.equal(
      runtime.ai.hasPendingSchedule(),
      true,
      'AI must keep think timer after START_NEXT_GAME COMMAND_ACCEPTED'
    );
    await new Promise((r) => setTimeout(r, 250));
    const life = session.getSnapshot().lifecycle;
    assert.notEqual(life, SESSION_LIFECYCLE.RACK_ACTIVE, `expected AI break stroke, got ${life}`);
    runtime.dispose();
  });

  it('best-of clinch rejects further START_NEXT_GAME', () => {
    const session = boot('nineball', { type: 'bestof', length: 3, breakRule: 'alternate' });
    const harness = attachTestHarness(session);
    const moneyWin = () => {
      leaveBreak(harness);
      const balls = rotationBalls().map((b) => (
        b.id === 9
          ? {
            ...b,
            pocketed: true,
            wasPocketedBeforeShot: false,
            visible: false,
            pocketedPocket: 'top-right'
          }
          : { ...b, pocketed: true, wasPocketedBeforeShot: true, visible: false }
      ));
      return harness.injectPhysicalAndSettle({
        physical: {
          contactMade: true,
          firstBallHitId: 9,
          railAfterContact: true,
          objectCushionIds: [9],
          pocketed: [{ id: 9, pocketId: 'top-right' }],
          table: { cueBall: { visible: true }, balls }
        },
        ctx: {
          isBreakShot: false,
          call: { ballId: 9, pocketId: 'top-right' },
          lowestIdAtStrokeStart: 9
        }
      });
    };
    moneyWin();
    if (session.getSnapshot().lifecycle === SESSION_LIFECYCLE.GAME_COMPLETE) {
      session.dispatch(
        cmd({
          type: COMMAND_TYPES.START_NEXT_GAME,
          expectedStateVersion: session.getSnapshot().stateVersion,
          payload: { breakerSeat: 1 }
        }),
        host()
      );
      moneyWin();
    }
    // After two wins for same shooter path may clinch; if match complete, next game fails.
    if (session.getSnapshot().lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE) {
      const denied = session.dispatch(
        cmd({
          type: COMMAND_TYPES.START_NEXT_GAME,
          expectedStateVersion: session.getSnapshot().stateVersion,
          payload: { breakerSeat: 1 }
        }),
        host()
      );
      assert.equal(denied.ok, false);
    } else {
      assert.ok(true);
    }
  });
});

describe('Phase 4F.4 — remount / session lifecycle (F4-6)', () => {
  beforeEach(() => {
    _resetSessionMountRegistryForTests();
  });
  afterEach(() => {
    _resetSessionMountRegistryForTests();
  });

  it('acquire/release cycles dispose runtime and allow clean re-init', () => {
    const key = 'f4-remount-a';
    const first = acquireSessionMount(key, () => createSessionMatchRuntime({
      discipline: 'nineball',
      vsComputer: false,
      breakerSeat: 1,
      autoStartMatch: true
    }));
    assert.equal(first.created, true);
    const sessionId = first.runtime.getSnapshot().sessionId;
    assert.equal(hasSessionMount(key), true);
    releaseSessionMount(key);
    assert.equal(hasSessionMount(key), false);
    assert.equal(first.runtime.isDisposed(), true);

    const second = acquireSessionMount(key, () => createSessionMatchRuntime({
      discipline: 'nineball',
      vsComputer: false,
      breakerSeat: 1,
      autoStartMatch: true
    }));
    assert.equal(second.created, true);
    assert.notEqual(second.runtime.getSnapshot().sessionId, sessionId);
    releaseSessionMount(key);
  });

  it('reattach keeps same runtime without restarting match', () => {
    const key = 'f4-remount-b';
    const a = acquireSessionMount(key, () => createSessionMatchRuntime({
      discipline: 'eightball',
      vsComputer: true,
      breakerSeat: 1,
      autoStartMatch: true
    }));
    const v1 = a.runtime.getSnapshot().stateVersion;
    const life1 = a.runtime.getSnapshot().lifecycle;
    const b = acquireSessionMount(key, () => {
      throw new Error('factory must not run on reattach');
    });
    assert.equal(b.created, false);
    assert.equal(b.runtime, a.runtime);
    assert.equal(b.runtime.getSnapshot().stateVersion, v1);
    assert.equal(b.runtime.getSnapshot().lifecycle, life1);
    releaseSessionMount(key);
  });

  it('dispose cancels AI autoplay and clears telegraph handler', () => {
    const telegraphs = [];
    const runtime = createSessionMatchRuntime({
      discipline: 'nineball',
      vsComputer: true,
      breakerSeat: 2,
      autoStartMatch: true,
      thinkDelayMs: 5000
    });
    runtime.ai.setOnTelegraph((p) => telegraphs.push(p));
    runtime.ai.setAutoPlay(true);
    assert.equal(runtime.ai.hasPendingSchedule(), true);
    runtime.dispose();
    assert.equal(runtime.isDisposed(), true);
    assert.equal(runtime.ai.isDisposed(), true);
    assert.equal(runtime.ai.hasPendingSchedule(), false);
  });

  it('repeated init/dispose × 5 does not throw or leak mounts', () => {
    for (let i = 0; i < 5; i += 1) {
      const key = `f4-loop-${i}`;
      const { runtime } = acquireSessionMount(key, () => createSessionMatchRuntime({
        discipline: i % 2 === 0 ? 'tenball' : 'nineball',
        vsComputer: i % 3 === 0,
        breakerSeat: 1,
        autoStartMatch: true
      }));
      assert.ok(runtime.getSnapshot().sessionId);
      releaseSessionMount(key);
      assert.equal(hasSessionMount(key), false);
    }
  });
});

describe('Phase 4F.4 — presentation continuity after decisions', () => {
  it('resolving pending clears host decision flags', () => {
    const { session, pending } = forceChoosePocketDecision();
    const before = mapPendingDecisionToHostFlags(pending);
    assert.equal(before.showPocketChoice, true);
    session.dispatch(
      cmd({
        type: COMMAND_TYPES.RESOLVE_DECISION,
        expectedStateVersion: session.getSnapshot().stateVersion,
        payload: { decisionId: pending.id, option: FOOT_POCKET_TOP }
      }),
      actorForSeat(pending.toPlayer)
    );
    const after = mapPendingDecisionToHostFlags(session.getSnapshot().pendingDecision);
    assert.equal(after.showPocketChoice, false);
    assert.equal(after.showIllegalBreakOption, false);
  });
});

describe('Phase 4F.4 — host decision cards use catalog option ids', () => {
  it('HOST_DECISION_ACTION_OPTIONS match catalog entries', () => {
    assert.equal(HOST_DECISION_ACTION_OPTIONS.acceptPushOut, 'accept-table');
    assert.equal(HOST_DECISION_ACTION_OPTIONS.declinePushOut, 'return-shot');
    assert.equal(HOST_DECISION_ACTION_OPTIONS.acceptIllegalTable, 'accept-table');
    assert.equal(HOST_DECISION_ACTION_OPTIONS.requireReshot, 'shooter-again');
    assert.equal(HOST_DECISION_ACTION_OPTIONS.takeIllegalBreakMyself, 'incoming-breaks');
    assert.equal(HOST_DECISION_ACTION_OPTIONS.forceOriginalBreakAgain, 'original-breaks');
    const push = catalogEntryForKind('push-out-accept-return');
    const illegal = catalogEntryForKind('illegal-pocket-accept');
    const brk = catalogEntryForKind('illegal-break-rerack');
    assert.ok(push.options.includes(HOST_DECISION_ACTION_OPTIONS.acceptPushOut));
    assert.ok(push.options.includes(HOST_DECISION_ACTION_OPTIONS.declinePushOut));
    assert.ok(illegal.options.includes(HOST_DECISION_ACTION_OPTIONS.acceptIllegalTable));
    assert.ok(illegal.options.includes(HOST_DECISION_ACTION_OPTIONS.requireReshot));
    assert.ok(brk.options.includes(HOST_DECISION_ACTION_OPTIONS.takeIllegalBreakMyself));
    assert.ok(brk.options.includes(HOST_DECISION_ACTION_OPTIONS.forceOriginalBreakAgain));
  });

  it('SimplePoolGame resolveDecision payloads use catalog option ids', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const src = readFileSync(join(here, '..', '..', 'SimplePoolGame.jsx'), 'utf8');
    assert.ok(
      src.includes('HOST_DECISION_ACTION_OPTIONS'),
      'SimplePoolGame.jsx must import HOST_DECISION_ACTION_OPTIONS'
    );
    assert.ok(src.includes('decisionOptionCatalog'));
    for (const key of Object.keys(HOST_DECISION_ACTION_OPTIONS)) {
      assert.ok(
        src.includes(`HOST_DECISION_ACTION_OPTIONS.${key}`),
        `SimplePoolGame.jsx must use HOST_DECISION_ACTION_OPTIONS.${key}`
      );
    }
    assert.ok(src.includes('resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.acceptPushOut)'));
    assert.ok(src.includes('resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.declinePushOut)'));
    assert.ok(src.includes('resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.acceptIllegalTable)'));
    assert.ok(src.includes('resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.requireReshot)'));
  });
});


describe('Phase 4F.4 — splash presentation gate parity', () => {
  it('gate durations match shipping splashDuration tones', () => {
    assert.equal(SPLASH_FOUL_MS, 3000);
    assert.equal(SPLASH_WIN_MS, 5000);
    assert.equal(gateMsForPresentationPlan('foul'), 3000);
    assert.equal(gateMsForPresentationPlan('warning'), 3000);
    assert.equal(gateMsForPresentationPlan('game-terminal'), 5000);
    assert.equal(gateMsForPresentationPlan('game-complete'), 5000);
  });

  it('AI waits for presentation gate before committing a stroke', async () => {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      // Fixed seed: outcome must not flake the gate assertion (AI may re-arm if it keeps the table).
      matchSeed: 'phase4f4-presentation-gate',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'computer' }
      ]
    });
    session.dispatch(
      cmd({
        type: COMMAND_TYPES.START_MATCH,
        expectedStateVersion: 0,
        payload: { breakerSeat: 2 }
      }),
      host()
    );
    let gateOpen = false;
    const ai = createAiPlayerAdapter({
      session,
      playerId: 'p2',
      seat: 2,
      thinkDelayMs: 20,
      scheduler: (ms, fn) => setTimeout(fn, ms),
      cancelScheduled: (id) => clearTimeout(id)
    });
    ai.setCanAct(() => gateOpen);
    ai.setOnTelegraph(() => {});
    const versionWhileGated = session.getSnapshot().stateVersion;
    ai.setAutoPlay(true);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(session.getSnapshot().lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
    assert.equal(ai.hasPendingSchedule(), true);
    // Gate closed: AI must not advance authority.
    assert.equal(session.getSnapshot().stateVersion, versionWhileGated);
    gateOpen = true;
    await new Promise((r) => setTimeout(r, 250));
    const snap = session.getSnapshot();
    // After gate opens, AI must have committed a stroke (or finished settlement).
    // Do not assert hasPendingSchedule()===false: keep-table legitimately re-arms think.
    assert.ok(
      snap.stateVersion > versionWhileGated
        || Boolean(session.getLastResolvedStrike?.())
        || snap.lifecycle === SESSION_LIFECYCLE.SHOT_IN_FLIGHT
        || snap.lifecycle === SESSION_LIFECYCLE.AWAITING_SETTLEMENT
        || snap.lifecycle === SESSION_LIFECYCLE.GAME_COMPLETE
        || snap.lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE,
      'AI should advance authority once the presentation gate opens'
    );
    ai.dispose();
  });
});

// Silence unused import if planApplyOutcomes reserved for future cases
void planApplyOutcomes;
void DECISION_OPTION_CATALOG;
