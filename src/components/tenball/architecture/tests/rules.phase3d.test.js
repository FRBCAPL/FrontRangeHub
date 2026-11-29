/**
 * Phase 3D — One Pocket rules extraction (reuses onePocketLogic.js).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createPhysicalShotResult,
  createInitialRulesState,
  planApplyOutcomes,
  planAuthorizedDecision,
  onePocketRules,
  evaluateOnePocketShot,
  settleOnePocketStroke,
  requestChoosePocketDecision,
  OUTCOME_TYPES,
  DECISION_KINDS,
  FOUL_CODES
} from '../../rules/index.js';
import {
  FOOT_POCKET_TOP,
  FOOT_POCKET_BOTTOM,
  applyFoulBallPenalty,
  hasWonOnePocket,
  classifyOnePocketPocketed,
  ONE_POCKET_RACE
} from '../../onePocketLogic.js';

function physical(partial = {}) {
  const balls = partial.table?.balls || [
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((id) => ({
      id, pocketed: false, wasPocketedBeforeShot: false, visible: true
    }))
  ];
  return createPhysicalShotResult({
    physicsEngineVersion: '2a.0.0',
    cueScratched: false,
    firstBallHitId: 1,
    contactMade: true,
    railAfterContact: true,
    objectCushionIds: [1],
    ...partial,
    table: { balls, ...(partial.table || {}) }
  });
}

function withTargets(state, bagExtras = {}) {
  return {
    ...state,
    onePocket: {
      owed: { 1: 0, 2: 0 },
      scoredIds: { 1: [], 2: [] },
      heldIllegalIds: [],
      inningScored: false,
      ...(state.onePocket || {}),
      ...bagExtras,
      targets: { 1: FOOT_POCKET_TOP, 2: FOOT_POCKET_BOTTOM }
    }
  };
}

describe('Phase 3D onePocketLogic remains source of truth', () => {
  it('helpers re-export classify / penalty / win', () => {
    assert.equal(onePocketRules.helpers.classifyOnePocketPocketed, classifyOnePocketPocketed);
    assert.equal(onePocketRules.helpers.applyFoulBallPenalty, applyFoulBallPenalty);
    assert.equal(onePocketRules.helpers.hasWonOnePocket, hasWonOnePocket);
    assert.equal(onePocketRules.helpers.ONE_POCKET_RACE, ONE_POCKET_RACE);
  });
});

describe('Phase 3D settleOnePocketStroke (shipping summaries)', () => {
  it('scores own pocket and continues', () => {
    const settled = settleOnePocketStroke({
      scores: { 1: 0, 2: 0 },
      bag: {
        targets: { 1: FOOT_POCKET_TOP, 2: FOOT_POCKET_BOTTOM },
        owed: { 1: 0, 2: 0 },
        scoredIds: { 1: [], 2: [] },
        heldIllegalIds: [],
        inningScored: false
      },
      shooter: 1,
      ballsPocketed: [{ id: 3, pocketedPocket: FOOT_POCKET_TOP }]
    });
    assert.equal(settled.continued, true);
    assert.equal(settled.scores[1], 1);
    assert.equal(settled.forShooterCount, 1);
  });

  it('foul penalty spots scored ball', () => {
    const settled = settleOnePocketStroke({
      scores: { 1: 2, 2: 0 },
      bag: {
        targets: { 1: FOOT_POCKET_TOP, 2: FOOT_POCKET_BOTTOM },
        owed: { 1: 0, 2: 0 },
        scoredIds: { 1: [5, 6], 2: [] },
        heldIllegalIds: [],
        inningScored: false
      },
      shooter: 1,
      ballsPocketed: [],
      foul: true,
      applyFoulPenalty: true
    });
    assert.equal(settled.scores[1], 1);
    assert.ok(settled.spotIds.includes(6));
  });
});

describe('Phase 3D one-pocket evaluateShot', () => {
  const rules = onePocketRules;

  it('legal score continues shooter', () => {
    const state = withTargets(rules.createInitialState({ phase: 'play', shooter: 1 }));
    const balls = physical().table.balls.map((b) => (
      b.id === 2
        ? { ...b, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: FOOT_POCKET_TOP }
        : b
    ));
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      firstBallHitId: 2,
      railAfterContact: true
    }), { isBreakShot: false });
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.nextRulesState.shooter, 1);
    assert.equal(plan.nextRulesState.scores[1], 1);
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.CONTINUE_SHOOTER));
  });

  it('miss switches without BIH', () => {
    const state = withTargets(rules.createInitialState({ phase: 'play', shooter: 1 }));
    const outcomes = evaluateOnePocketShot(state, physical({
      firstBallHitId: 1,
      contactMade: true,
      railAfterContact: true
    }), { isBreakShot: false });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.SWITCH_SHOOTER));
    assert.ok(!outcomes.some((o) => o.type === OUTCOME_TYPES.BALL_IN_HAND));
  });

  it('scratch foul → kitchen BIH + foul penalty', () => {
    const state = withTargets(rules.createInitialState({
      phase: 'play',
      shooter: 1,
      scores: { 1: 1, 2: 0 },
      onePocket: {
        targets: { 1: FOOT_POCKET_TOP, 2: FOOT_POCKET_BOTTOM },
        owed: { 1: 0, 2: 0 },
        scoredIds: { 1: [4], 2: [] },
        heldIllegalIds: [],
        inningScored: false
      }
    }));
    const outcomes = rules.evaluateShot(state, physical({
      cueScratched: true,
      contactMade: true,
      firstBallHitId: 1,
      railAfterContact: true
    }), { isBreakShot: false });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.FOUL && o.code === FOUL_CODES.SCRATCH));
    const bih = outcomes.find((o) => o.type === OUTCOME_TYPES.BALL_IN_HAND);
    assert.ok(bih);
    assert.equal(bih.region, 'kitchen');
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.nextRulesState.shooter, 2);
    assert.equal(plan.nextRulesState.scores[1], 0);
  });

  it('no-rail foul leaves table in position (no BIH)', () => {
    const state = withTargets(rules.createInitialState({ phase: 'play', shooter: 1 }));
    const outcomes = rules.evaluateShot(state, physical({
      contactMade: true,
      firstBallHitId: 1,
      railAfterContact: false,
      objectCushionIds: []
    }), { isBreakShot: false });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.FOUL && o.code === 'no_rail_contact'));
    assert.ok(!outcomes.some((o) => o.type === OUTCOME_TYPES.BALL_IN_HAND));
  });

  it('race-to-8 with zero owes wins', () => {
    const state = withTargets(rules.createInitialState({
      phase: 'play',
      shooter: 1,
      scores: { 1: 7, 2: 0 }
    }));
    const balls = physical().table.balls.map((b) => (
      b.id === 1
        ? { ...b, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: FOOT_POCKET_TOP }
        : b
    ));
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      firstBallHitId: 1,
      railAfterContact: true
    }), { isBreakShot: false });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.RACK_WIN));
    assert.equal(outcomes.find((o) => o.type === OUTCOME_TYPES.RACK_WIN).reason, 'one-pocket-race');
  });

  it('win blocked while owes remain (continue keeps owes until inning ends)', () => {
    const state = withTargets(rules.createInitialState({
      phase: 'play',
      shooter: 1,
      scores: { 1: 7, 2: 0 }
    }), {
      owed: { 1: 1, 2: 0 },
      scoredIds: { 1: [2, 3, 4, 5, 6, 7, 8], 2: [] }
    });
    const balls = physical().table.balls.map((b) => (
      b.id === 1
        ? { ...b, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: FOOT_POCKET_TOP }
        : b
    ));
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      firstBallHitId: 1,
      railAfterContact: true
    }), { isBreakShot: false });
    assert.ok(!outcomes.some((o) => o.type === OUTCOME_TYPES.RACK_WIN));
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.nextRulesState.scores[1], 8);
    assert.equal(plan.nextRulesState.onePocket.owed[1], 1);
  });

  it('choose-pocket decision assigns opposite feet', () => {
    const state = rules.createInitialState({ phase: 'break', shooter: 1 });
    const offered = planApplyOutcomes(state, [
      requestChoosePocketDecision(1, state, { breaker: 1 })
    ]);
    assert.equal(offered.ok, true);
    assert.equal(offered.pendingDecision.kind, DECISION_KINDS.CHOOSE_POCKET);
    const applied = planAuthorizedDecision(
      offered.nextRulesState,
      {
        type: 'resolveDecision',
        decisionId: offered.pendingDecision.id,
        actorId: 1,
        option: FOOT_POCKET_TOP,
        expectedStateVersion: offered.nextRulesState.stateVersion
      },
      (decision) => rules.applyDecision(offered.nextRulesState, {
        ...decision,
        payload: { breaker: 1 }
      })
    );
    assert.equal(applied.ok, true);
    assert.equal(applied.nextRulesState.onePocket.targets[1], FOOT_POCKET_TOP);
    assert.equal(applied.nextRulesState.onePocket.targets[2], FOOT_POCKET_BOTTOM);
  });

  it('legal break with own pocket continues', () => {
    const state = withTargets(rules.createInitialState({ phase: 'break', shooter: 1 }));
    const balls = physical().table.balls.map((b) => (
      b.id === 5
        ? { ...b, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: FOOT_POCKET_TOP }
        : b
    ));
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      firstBallHitId: 1,
      objectCushionIds: [1],
      railAfterContact: true
    }), { isBreakShot: true, shooterTargetPocket: FOOT_POCKET_TOP });
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.nextRulesState.phase, 'play');
    assert.equal(plan.nextRulesState.shooter, 1);
  });
});

describe('Phase 3D registry', () => {
  it('onepocket is registered', () => {
    assert.equal(onePocketRules.id, 'onepocket');
  });
});
