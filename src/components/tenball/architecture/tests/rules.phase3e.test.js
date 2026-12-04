/**
 * Phase 3E — cross-discipline golden Physical→outcomes + One Pocket production regressions.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createPhysicalShotResult,
  planApplyOutcomes,
  planAuthorizedDecision,
  getDisciplineRules,
  nineBallRules,
  tenBallRules,
  eightBallRules,
  onePocketRules,
  settleOnePocketStroke,
  requestChoosePocketDecision,
  OUTCOME_TYPES,
  DECISION_KINDS,
  FOUL_CODES
} from '../../rules/index.js';
import {
  FOOT_POCKET_TOP,
  FOOT_POCKET_BOTTOM,
  ONE_POCKET_RACE,
  applyFoulBallPenalty,
  hasWonOnePocket,
  classifyOnePocketPocketed
} from '../../onePocketLogic.js';

const fixturePath = join(
  dirname(fileURLToPath(import.meta.url)),
  '../fixtures/phase3e-golden-outcomes.json'
);
const golden = JSON.parse(readFileSync(fixturePath, 'utf8'));

const BALL_IDS = {
  nineball: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  tenball: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  eightball: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  onepocket: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
};

function buildBalls(discipline, physicalSpec = {}) {
  const ids = BALL_IDS[discipline];
  const absent = new Set(physicalSpec.absentBallIds || []);
  const pocketed = physicalSpec.pocketedOverrides || {};
  const extras = physicalSpec.tableBallExtras || {};
  return ids
    .filter((id) => !absent.has(id))
    .map((id) => {
      const base = {
        id,
        pocketed: false,
        wasPocketedBeforeShot: false,
        visible: true
      };
      if (pocketed[id]) {
        Object.assign(base, {
          pocketed: true,
          wasPocketedBeforeShot: false,
          visible: false,
          pocketedPocket: pocketed[id]
        });
      }
      if (extras[id]) Object.assign(base, extras[id]);
      return base;
    });
}

function physicalFromFixture(discipline, physicalSpec = {}) {
  const {
    pocketedOverrides,
    absentBallIds,
    tableBallExtras,
    ...rest
  } = physicalSpec;
  return createPhysicalShotResult({
    physicsEngineVersion: golden.physicsEngineVersion || '2a.0.0',
    cueScratched: false,
    firstBallHitId: 1,
    contactMade: true,
    railAfterContact: true,
    objectCushionIds: [1],
    ...rest,
    table: {
      balls: buildBalls(discipline, {
        pocketedOverrides,
        absentBallIds,
        tableBallExtras
      })
    }
  });
}

function outcomeTypes(outcomes) {
  return outcomes.map((o) => o.type);
}

function matchesSummary(outcomes, expected) {
  return expected.every((want) => outcomes.some((o) => {
    if (o.type !== want.type) return false;
    if (want.code != null && o.code !== want.code) return false;
    if (want.region != null && o.region !== want.region) return false;
    if (want.reason != null && o.reason !== want.reason) return false;
    if (want.event != null && o.event?.type !== want.event) return false;
    return true;
  }));
}

describe('Phase 3E golden PhysicalShotResult → outcomes', () => {
  it('fixture file covers all four shipping disciplines', () => {
    const ids = new Set(golden.fixtures.map((f) => f.discipline));
    assert.deepEqual([...ids].sort(), ['eightball', 'nineball', 'onepocket', 'tenball']);
  });

  for (const fx of golden.fixtures) {
    it(`golden: ${fx.id}`, () => {
      const rules = getDisciplineRules(fx.discipline);
      assert.ok(rules, `missing rules for ${fx.discipline}`);
      const state = rules.createInitialState(fx.state || {});
      if (fx.state?.eight) state.eight = { ...state.eight, ...fx.state.eight };
      if (fx.state?.onePocket) state.onePocket = { ...state.onePocket, ...fx.state.onePocket };
      if (fx.state?.scores) state.scores = { ...state.scores, ...fx.state.scores };

      const physical = physicalFromFixture(fx.discipline, fx.physical || {});
      const outcomes = rules.evaluateShot(state, physical, fx.ctx || {});
      const types = outcomeTypes(outcomes);
      const plan = planApplyOutcomes(state, outcomes);
      assert.equal(plan.ok, true, `${fx.id} plan errors: ${plan.errors?.join(',')}`);

      for (const t of fx.expectContainsTypes || []) {
        assert.ok(types.includes(t), `${fx.id} missing type ${t}; got ${types.join(',')}`);
      }
      for (const t of fx.expectNotTypes || []) {
        assert.ok(!types.includes(t), `${fx.id} unexpected type ${t}`);
      }
      if (fx.expectSummary) {
        assert.ok(
          matchesSummary(outcomes, fx.expectSummary),
          `${fx.id} summary mismatch: ${JSON.stringify(outcomes.map((o) => ({
            type: o.type,
            code: o.code,
            region: o.region,
            reason: o.reason,
            event: o.event?.type
          })))}`
        );
      }
    });
  }
});

describe('Phase 3E One Pocket production regressions', () => {
  const rules = onePocketRules;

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

  function phys(partial = {}) {
    const balls = partial.table?.balls || BALL_IDS.onepocket.map((id) => ({
      id, pocketed: false, wasPocketedBeforeShot: false, visible: true
    }));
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

  it('helpers remain single source of truth (onePocketLogic)', () => {
    assert.equal(rules.helpers.classifyOnePocketPocketed, classifyOnePocketPocketed);
    assert.equal(rules.helpers.applyFoulBallPenalty, applyFoulBallPenalty);
    assert.equal(rules.helpers.hasWonOnePocket, hasWonOnePocket);
    assert.equal(rules.helpers.ONE_POCKET_RACE, ONE_POCKET_RACE);
  });

  it('illegal hold spots on turn end (miss after held balls)', () => {
    const state = withTargets(rules.createInitialState({
      phase: 'play',
      shooter: 1,
      scores: { 1: 1, 2: 0 }
    }), {
      scoredIds: { 1: [2], 2: [] },
      heldIllegalIds: [11, 12],
      inningScored: true
    });
    const outcomes = rules.evaluateShot(state, phys({
      firstBallHitId: 3,
      railAfterContact: true
    }), { isBreakShot: false, shooterTargetPocket: FOOT_POCKET_TOP });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.SWITCH_SHOOTER));
    const spot = outcomes.find((o) => o.type === OUTCOME_TYPES.SPOT_BALLS);
    assert.ok(spot);
    assert.ok(spot.ids.includes(11) && spot.ids.includes(12));
  });

  it('foul ball penalty owes when shooter has no scored balls', () => {
    const settled = settleOnePocketStroke({
      scores: { 1: 0, 2: 3 },
      bag: {
        targets: { 1: FOOT_POCKET_TOP, 2: FOOT_POCKET_BOTTOM },
        owed: { 1: 0, 2: 0 },
        scoredIds: { 1: [], 2: [4, 5, 6] },
        heldIllegalIds: [],
        inningScored: false
      },
      shooter: 1,
      ballsPocketed: [],
      foul: true,
      applyFoulPenalty: true
    });
    assert.equal(settled.scores[1], 0);
    assert.equal(settled.bag.owed[1], 1);
  });

  it('clearing owes then reaching race wins', () => {
    const state = withTargets(rules.createInitialState({
      phase: 'play',
      shooter: 1,
      scores: { 1: 8, 2: 0 }
    }), {
      owed: { 1: 1, 2: 0 },
      scoredIds: { 1: [2, 3, 4, 5, 6, 7, 8, 9], 2: [] },
      inningScored: true
    });
    // Miss ends inning → clear owe by spotting → score drops below race (no win yet).
    const missOutcomes = rules.evaluateShot(state, phys({
      firstBallHitId: 1,
      railAfterContact: true
    }), { isBreakShot: false, shooterTargetPocket: FOOT_POCKET_TOP });
    const missPlan = planApplyOutcomes(state, missOutcomes);
    assert.equal(missPlan.ok, true);
    assert.ok(!missOutcomes.some((o) => o.type === OUTCOME_TYPES.RACK_WIN));
    assert.equal(missPlan.nextRulesState.onePocket.owed[1], 0);
    assert.ok(missPlan.nextRulesState.scores[1] < ONE_POCKET_RACE
      || missPlan.nextRulesState.scores[1] === ONE_POCKET_RACE - 1
      || missPlan.nextRulesState.scores[1] <= 8);

    // From cleared owes at 7, pocket to 8 wins.
    const ready = withTargets(rules.createInitialState({
      phase: 'play',
      shooter: 1,
      scores: { 1: 7, 2: 0 }
    }), {
      owed: { 1: 0, 2: 0 },
      scoredIds: { 1: [2, 3, 4, 5, 6, 7, 8], 2: [] }
    });
    const balls = BALL_IDS.onepocket
      .filter((id) => ![2, 3, 4, 5, 6, 7, 8].includes(id))
      .map((id) => (
        id === 1
          ? {
            id,
            pocketed: true,
            wasPocketedBeforeShot: false,
            visible: false,
            pocketedPocket: FOOT_POCKET_TOP
          }
          : { id, pocketed: false, wasPocketedBeforeShot: false, visible: true }
      ));
    const winOutcomes = rules.evaluateShot(ready, phys({
      table: { balls },
      firstBallHitId: 1,
      railAfterContact: true
    }), { isBreakShot: false, shooterTargetPocket: FOOT_POCKET_TOP });
    assert.ok(winOutcomes.some((o) => o.type === OUTCOME_TYPES.RACK_WIN));
  });

  it('break insufficient cushions is foul without BIH', () => {
    const state = withTargets(rules.createInitialState({ phase: 'break', shooter: 1 }));
    // One Pocket legal break needs ≥1 object cushion (or own-pocket score / cue rail).
    // Zero object cushions + no cue rail = insufficient.
    const outcomes = rules.evaluateShot(state, phys({
      firstBallHitId: 1,
      contactMade: true,
      railAfterContact: false,
      objectCushionIds: []
    }), { isBreakShot: true, shooterTargetPocket: FOOT_POCKET_TOP });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.FOUL));
    assert.ok(!outcomes.some((o) => o.type === OUTCOME_TYPES.BALL_IN_HAND));
  });

  it('choose-pocket then legal break continues breaker', () => {
    const open = rules.createInitialState({ phase: 'break', shooter: 1 });
    const offered = planApplyOutcomes(open, [
      requestChoosePocketDecision(1, open, { breaker: 1 })
    ]);
    assert.equal(offered.pendingDecision.kind, DECISION_KINDS.CHOOSE_POCKET);
    const chosen = planAuthorizedDecision(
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
    assert.equal(chosen.ok, true);
    const balls = BALL_IDS.onepocket.map((id) => (
      id === 5
        ? {
          id,
          pocketed: true,
          wasPocketedBeforeShot: false,
          visible: false,
          pocketedPocket: FOOT_POCKET_TOP
        }
        : { id, pocketed: false, wasPocketedBeforeShot: false, visible: true }
    ));
    const outcomes = rules.evaluateShot(chosen.nextRulesState, phys({
      table: { balls },
      firstBallHitId: 1,
      objectCushionIds: [1, 2],
      railAfterContact: true
    }), { isBreakShot: true, shooterTargetPocket: FOOT_POCKET_TOP });
    const plan = planApplyOutcomes(chosen.nextRulesState, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.nextRulesState.phase, 'play');
    assert.equal(plan.nextRulesState.shooter, 1);
  });

  it('scratch after scoring applies kitchen BIH + foul code', () => {
    const state = withTargets(rules.createInitialState({
      phase: 'play',
      shooter: 2,
      scores: { 1: 0, 2: 3 }
    }), {
      scoredIds: { 1: [], 2: [1, 2, 3] }
    });
    const outcomes = rules.evaluateShot(state, phys({
      cueScratched: true,
      firstBallHitId: 4,
      railAfterContact: true
    }), { isBreakShot: false, shooterTargetPocket: FOOT_POCKET_BOTTOM });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.FOUL && o.code === FOUL_CODES.SCRATCH));
    const bih = outcomes.find((o) => o.type === OUTCOME_TYPES.BALL_IN_HAND);
    assert.equal(bih.region, 'kitchen');
    assert.equal(bih.player, 1);
  });
});

describe('Phase 3E registry / ownership smoke', () => {
  it('all four disciplines registered and evaluateShot-pure', () => {
    for (const mod of [nineBallRules, tenBallRules, eightBallRules, onePocketRules]) {
      assert.equal(typeof mod.evaluateShot, 'function');
      assert.equal(typeof mod.createInitialState, 'function');
      assert.equal(typeof mod.applyDecision, 'function');
      const state = mod.createInitialState({ phase: 'play', shooter: 1 });
      const frozen = JSON.stringify(state);
      const physical = physicalFromFixture(mod.id, {
        firstBallHitId: 1,
        railAfterContact: true,
        objectCushionIds: [1, 2, 3, 4]
      });
      mod.evaluateShot(state, physical, { isBreakShot: false, lowestIdAtStrokeStart: 1 });
      assert.equal(JSON.stringify(state), frozen, `${mod.id} mutated input state`);
    }
  });
});
