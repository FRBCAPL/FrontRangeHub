/**
 * Phase 3A — contracts, purity, serialization, foul classification, ordering, pending decisions.
 * Behavior regression (shipping foul codes) — not CSI compliance gold-plating.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  RULES_CONTRACT_VERSION,
  FOUL_CODES,
  OUTCOME_TYPES,
  DECISION_KINDS,
  createPhysicalShotResult,
  createInitialRulesState,
  classifyFoul,
  classifyPushOutFoul,
  foulInputFromPhysical,
  evaluateThreeFoulProgress,
  isPushOutAvailableAfterBreak,
  isPushOutAvailableAfterBreakFoul,
  isBreakRelatedFoul,
  sortOutcomes,
  resolveOutcomeConflicts,
  batchRequiresDecision,
  applyOutcomes,
  planApplyOutcomes,
  planApplyDecision,
  snapshotRulesState,
  assertSerializable,
  roundTripJson,
  deepFreeze,
  foul as foulOutcome,
  warning,
  scoreDelta,
  oweDelta,
  spotBalls,
  switchShooter,
  continueShooter,
  requestPushOutDecision,
  requestIllegalPocketDecision,
  gameLoss,
  rackWin,
  rulesEvent,
  ballInHand,
  patchState
} from '../../rules/index.js';

function cloneJson(v) {
  return JSON.parse(JSON.stringify(v));
}

describe('Phase 3A contracts', () => {
  it('creates serializable PhysicalShotResult and RulesState', () => {
    const physical = createPhysicalShotResult({
      physicsEngineVersion: 'phase2',
      cueScratched: false,
      firstBallHitId: 1,
      contactMade: true,
      railAfterContact: true,
      objectCushionIds: [2, 3, 4, 5],
      pocketed: [{ id: 3, pocketId: 'top-left' }],
      table: { balls: [{ id: 1, x: 1 }], cueBall: { x: 0, y: 0 } }
    });
    const state = createInitialRulesState('tenball', { phase: 'play', shooter: 2 });
    assert.equal(state.contractVersion, RULES_CONTRACT_VERSION);
    assert.equal(state.pendingDecision, null);
    assertSerializable(physical);
    assertSerializable(state);
    assert.deepEqual(roundTripJson(physical), physical);
    assert.deepEqual(roundTripJson(state), state);
  });

  it('reserves Straight / Bank bags without implementing them', () => {
    const straight = createInitialRulesState('straight', {
      straight: { points: { 1: 0, 2: 0 }, ballsOnTable: 15 }
    });
    const bank = createInitialRulesState('bank', { bank: { requiredBanks: 1 } });
    assert.equal(straight.disciplineId, 'straight');
    assert.equal(bank.disciplineId, 'bank');
    assertSerializable(straight);
    assertSerializable(bank);
  });
});

describe('Phase 3A purity & immutability', () => {
  it('classifyFoul does not mutate input balls', () => {
    const balls = [
      { id: 1, pocketed: false, wasPocketedBeforeShot: false },
      { id: 2, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'top-left' }
    ];
    deepFreeze(balls);
    const input = {
      isPushOut: false,
      cueVisible: true,
      phase: 'play',
      firstBallHitId: 1,
      contactMade: true,
      railAfterContact: true,
      objectCushionCount: 0,
      cueCushionBeforeContact: false,
      balls,
      lowestBallId: 1,
      legalObjectIds: null,
      disciplineFamily: 'rotation',
      shooterTargetPocket: null
    };
    deepFreeze(input);
    assert.equal(classifyFoul(input), null);
  });

  it('applyOutcomes is repeatable and non-mutating', () => {
    const state = createInitialRulesState('nineball', {
      consecutiveFouls: { 1: 1, 2: 0 },
      threeFoulWarned: { 1: false, 2: false }
    });
    const frozen = deepFreeze(cloneJson(state));
    const progress = evaluateThreeFoulProgress({
      enabled: true,
      consecutiveBefore: frozen.consecutiveFouls[1],
      warnedBefore: frozen.threeFoulWarned[1]
    });
    const outcomes = [
      foulOutcome(FOUL_CODES.NO_CONTACT, 1),
      patchState({ consecutiveFouls: { ...frozen.consecutiveFouls, 1: progress.consecutive } }),
      warning('three-foul-warning', 1),
      switchShooter(2),
      ballInHand(2, 'anywhere')
    ];
    const a = applyOutcomes(frozen, outcomes);
    const b = applyOutcomes(frozen, outcomes);
    assert.deepEqual(a.state, b.state);
    assert.equal(frozen.consecutiveFouls[1], 1);
    assert.equal(a.state.consecutiveFouls[1], 2);
    assert.equal(a.state.threeFoulWarned[1], true);
    assert.equal(a.state.shooter, 2);
  });
});

describe('Phase 3A foul classification (shipping behavior)', () => {
  const basePlay = {
    isPushOut: false,
    cueVisible: true,
    phase: 'play',
    firstBallHitId: 1,
    contactMade: true,
    railAfterContact: true,
    objectCushionCount: 0,
    cueCushionBeforeContact: false,
    balls: [{ id: 1, pocketed: false, wasPocketedBeforeShot: false }],
    lowestBallId: 1,
    legalObjectIds: null,
    disciplineFamily: 'rotation',
    shooterTargetPocket: null
  };

  it('scratch', () => {
    assert.equal(classifyFoul({ ...basePlay, cueVisible: false }), FOUL_CODES.SCRATCH);
  });

  it('wrong ball first (rotation)', () => {
    assert.equal(
      classifyFoul({ ...basePlay, firstBallHitId: 3, lowestBallId: 1 }),
      FOUL_CODES.WRONG_BALL_FIRST
    );
  });

  it('no contact in play', () => {
    assert.equal(
      classifyFoul({
        ...basePlay,
        firstBallHitId: null,
        contactMade: false,
        railAfterContact: false
      }),
      FOUL_CODES.NO_CONTACT
    );
  });

  it('no rail after contact without pocket', () => {
    assert.equal(
      classifyFoul({ ...basePlay, railAfterContact: false }),
      FOUL_CODES.NO_RAIL_CONTACT
    );
  });

  it('pocket without rail is legal', () => {
    assert.equal(
      classifyFoul({
        ...basePlay,
        railAfterContact: false,
        balls: [{ id: 2, pocketed: true, wasPocketedBeforeShot: false }]
      }),
      null
    );
  });

  it('push-out detectFouls path returns null; scratch via classifyPushOutFoul', () => {
    assert.equal(classifyFoul({ ...basePlay, isPushOut: true, cueVisible: false }), null);
    assert.equal(classifyPushOutFoul({ cueVisible: false }), FOUL_CODES.SCRATCH);
    assert.equal(classifyPushOutFoul({ cueScratched: true }), FOUL_CODES.SCRATCH);
    assert.equal(classifyPushOutFoul({ cueVisible: true }), null);
  });

  it('break: cushion before contact', () => {
    assert.equal(
      classifyFoul({
        ...basePlay,
        phase: 'break',
        cueCushionBeforeContact: true,
        firstBallHitId: 1
      }),
      FOUL_CODES.BREAK_CUSHION_FIRST
    );
  });

  it('break: wrong ball first (rotation)', () => {
    assert.equal(
      classifyFoul({
        ...basePlay,
        phase: 'break',
        firstBallHitId: 5,
        objectCushionCount: 4
      }),
      FOUL_CODES.BREAK_WRONG_BALL_FIRST
    );
  });

  it('break: insufficient cushions (9/10/8)', () => {
    assert.equal(
      classifyFoul({
        ...basePlay,
        phase: 'break',
        firstBallHitId: 1,
        objectCushionCount: 2,
        balls: [{ id: 1, pocketed: false, wasPocketedBeforeShot: false }]
      }),
      FOUL_CODES.BREAK_INSUFFICIENT_CUSHIONS
    );
  });

  it('8-ball wrong ball first uses legalObjectIds', () => {
    assert.equal(
      classifyFoul({
        ...basePlay,
        disciplineFamily: 'eightball',
        firstBallHitId: 9,
        legalObjectIds: [1, 2, 3, 4, 5, 6, 7]
      }),
      FOUL_CODES.WRONG_BALL_FIRST
    );
  });

  it('One Pocket has no wrong-ball-first in play', () => {
    assert.equal(
      classifyFoul({
        ...basePlay,
        disciplineFamily: 'onepocket',
        firstBallHitId: 9,
        lowestBallId: 1
      }),
      null
    );
  });

  it('foulInputFromPhysical bridges PhysicalShotResult', () => {
    const physical = createPhysicalShotResult({
      cueScratched: false,
      firstBallHitId: 2,
      contactMade: true,
      railAfterContact: false,
      objectCushionIds: [],
      table: {
        balls: [{ id: 1, pocketed: false, wasPocketedBeforeShot: false }]
      }
    });
    const input = foulInputFromPhysical(physical, {
      isBreakShot: false,
      isPushOutStroke: false,
      disciplineFamily: 'rotation',
      lowestIdAtStrokeStart: 1
    }, { phase: 'play' });
    assert.equal(classifyFoul(input), FOUL_CODES.WRONG_BALL_FIRST);
  });
});

describe('Phase 3A three-foul & push-out primitives', () => {
  it('warns at 2; loses at 3 only if warned', () => {
    const w = evaluateThreeFoulProgress({ enabled: true, consecutiveBefore: 1, warnedBefore: false });
    assert.equal(w.consecutive, 2);
    assert.equal(w.warnNow, true);
    assert.equal(w.loss, false);

    const loss = evaluateThreeFoulProgress({ enabled: true, consecutiveBefore: 2, warnedBefore: true });
    assert.equal(loss.loss, true);

    const lateWarn = evaluateThreeFoulProgress({
      enabled: true,
      consecutiveBefore: 2,
      warnedBefore: false
    });
    assert.equal(lateWarn.loss, false);
    assert.equal(lateWarn.warnNow, true);
  });

  it('disabled three-foul stays at zero consecutive tracking', () => {
    const r = evaluateThreeFoulProgress({ enabled: false, consecutiveBefore: 5, warnedBefore: true });
    assert.equal(r.consecutive, 0);
    assert.equal(r.loss, false);
  });

  it('push-out eligibility helpers', () => {
    assert.equal(
      isPushOutAvailableAfterBreak({ allowPushOut: true, previousPhase: 'break', allStopped: true }),
      true
    );
    // CSI §3-4: break foul → BIH only; never push-out.
    assert.equal(
      isPushOutAvailableAfterBreakFoul({ allowPushOut: true, wasBreakRelated: true }),
      false
    );
    assert.equal(isBreakRelatedFoul('break_cushion_first', {}), true);
    assert.equal(isBreakRelatedFoul('scratch', { phase: 'break' }), true);
    assert.equal(isBreakRelatedFoul('scratch', { phase: 'play' }), false);
  });
});

describe('Phase 3A outcome ordering & pending decisions', () => {
  it('sorts by precedence', () => {
    const state = createInitialRulesState('tenball');
    const mixed = [
      rulesEvent({ type: 'note' }),
      switchShooter(2),
      foulOutcome('scratch', 1),
      requestPushOutDecision(2, state),
      scoreDelta(1, 1, 'pocket')
    ];
    const sorted = sortOutcomes(mixed);
    assert.equal(sorted[0].type, OUTCOME_TYPES.REQUEST_DECISION);
    assert.equal(sorted[1].type, OUTCOME_TYPES.FOUL);
    assert.equal(sorted[2].type, OUTCOME_TYPES.SCORE_DELTA);
  });

  it('keeps multiple score/owe deltas; rejects contradictory terminals', () => {
    const ok = resolveOutcomeConflicts([
      scoreDelta(1, 2, 'a'),
      scoreDelta(1, -1, 'b'),
      oweDelta(2, 1, 'owe'),
      rackWin(1, 'race')
    ]);
    assert.equal(ok.ok, true);
    assert.equal(ok.ordered.filter((o) => o.type === OUTCOME_TYPES.SCORE_DELTA).length, 2);

    const bad = resolveOutcomeConflicts([
      rackWin(1, 'race'),
      gameLoss(2, 'three-foul')
    ]);
    assert.equal(bad.ok, false);
    assert.ok(bad.errors.includes('contradictory-terminals'));
  });

  it('rejects contradictory turn control (no silent last-wins)', () => {
    const bad = resolveOutcomeConflicts([
      switchShooter(2),
      ballInHand(2, 'anywhere'),
      switchShooter(1)
    ]);
    assert.equal(bad.ok, false);
    assert.ok(bad.errors.includes('contradictory-switch-shooter'));
  });

  it('pending decision is explicit state after apply', () => {
    const state = createInitialRulesState('tenball', { shooter: 1, phase: 'play' });
    const plan = planApplyOutcomes(state, [
      requestPushOutDecision(2, state)
    ]);
    assert.equal(plan.ok, true);
    assert.equal(plan.awaitingDecision, true);
    assert.equal(plan.pendingDecision.kind, DECISION_KINDS.PUSH_OUT_ACCEPT_RETURN);
    assert.equal(plan.pendingDecision.toPlayer, 2);
    assert.ok(plan.pendingDecision.id);
    assert.ok(batchRequiresDecision(plan.appliedOutcomes));
    assertSerializable(plan.nextRulesState);
    assert.deepEqual(snapshotRulesState(plan.nextRulesState), plan.nextRulesState);

    const after = planApplyDecision(plan.nextRulesState, [switchShooter(1)]);
    assert.equal(after.ok, true);
    assert.equal(after.pendingDecision, null);
    assert.equal(after.nextRulesState.shooter, 1);
  });

  it('illegal-pocket decision contract', () => {
    const state = createInitialRulesState('tenball');
    const plan = planApplyOutcomes(state, [requestIllegalPocketDecision(2, [5, 7], state)]);
    assert.equal(plan.ok, true);
    assert.equal(plan.pendingDecision.kind, DECISION_KINDS.ILLEGAL_POCKET_ACCEPT);
    assert.deepEqual(plan.pendingDecision.payload.balls, [5, 7]);
  });

  it('rejects patchState shooter bypass', () => {
    const state = createInitialRulesState('tenball');
    const plan = planApplyOutcomes(state, [patchState({ shooter: 2 })]);
    assert.equal(plan.ok, false);
    assert.ok(plan.errors.some((e) => e.includes('patch-state-forbidden:shooter')));
  });

  it('One Pocket-like multi-outcome batch applies atomically', () => {
    const state = createInitialRulesState('onepocket', {
      shooter: 1,
      onePocket: { owed: { 1: 0, 2: 0 }, targets: { 1: 'bottom-right', 2: 'bottom-left' } }
    });
    const before = JSON.stringify(state);
    const plan = planApplyOutcomes(state, [
      foulOutcome(FOUL_CODES.SCRATCH, 1),
      patchState({ consecutiveFouls: { 1: 1, 2: 0 } }),
      oweDelta(1, 1, 'foul-penalty'),
      scoreDelta(1, -1, 'spot-from-score'),
      spotBalls([3], 'foul-spot'),
      switchShooter(2),
      ballInHand(2, 'kitchen')
    ]);
    assert.equal(plan.ok, true);
    assert.equal(JSON.stringify(state), before);
    assert.equal(plan.nextRulesState.onePocket.owed[1], 1);
    assert.equal(plan.nextRulesState.scores[1], -1);
    assert.equal(plan.nextRulesState.shooter, 2);
    assert.equal(plan.nextRulesState.consecutiveFouls[1], 1);
    assert.ok(plan.tableHints.some((h) => h.kind === 'spot-balls'));
  });
});
