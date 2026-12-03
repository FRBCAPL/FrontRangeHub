/**
 * Phase 3B — conflict rejection, decision auth, 9/10 evaluateShot vs expected shipping summaries.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createPhysicalShotResult,
  createInitialRulesState,
  resolveOutcomeConflicts,
  planApplyOutcomes,
  planAuthorizedDecision,
  authorizePlayerDecision,
  switchShooter,
  continueShooter,
  ballInHand,
  rackWin,
  gameLoss,
  requestPushOutDecision,
  OUTCOME_TYPES,
  DECISION_KINDS,
  nineBallRules,
  tenBallRules,
  evaluateRotationShot,
  resetDecisionSeqForTests
} from '../../rules/index.js';

function physical(partial) {
  return createPhysicalShotResult({
    physicsEngineVersion: '2a.0.0',
    cueScratched: false,
    firstBallHitId: 1,
    contactMade: true,
    railAfterContact: true,
    objectCushionIds: [1, 2, 3, 4],
    table: {
      balls: [
        { id: 1, pocketed: false, wasPocketedBeforeShot: false },
        { id: 9, pocketed: false, wasPocketedBeforeShot: false },
        { id: 10, pocketed: false, wasPocketedBeforeShot: false }
      ]
    },
    ...partial
  });
}

function outcomeTypes(outcomes) {
  return outcomes.map((o) => o.type);
}

function hasEvent(outcomes, type) {
  return outcomes.some((o) => o.type === OUTCOME_TYPES.EVENT && o.event?.type === type);
}

describe('Phase 3B conflict rejection', () => {
  it('rejects BIH assigned to wrong player vs switch', () => {
    const r = resolveOutcomeConflicts([
      switchShooter(2),
      ballInHand(1, 'anywhere')
    ]);
    assert.equal(r.ok, false);
    assert.ok(r.errors.includes('ball-in-hand-unauthorized-player'));
  });

  it('rejects terminal with turn control', () => {
    const r = resolveOutcomeConflicts([
      rackWin(1, 'money'),
      continueShooter()
    ]);
    assert.equal(r.ok, false);
    assert.ok(r.errors.includes('terminal-with-turn-control'));
  });

  it('rejects switch + continue', () => {
    const r = resolveOutcomeConflicts([
      switchShooter(2),
      continueShooter()
    ]);
    assert.equal(r.ok, false);
    assert.ok(r.errors.includes('contradictory-turn-control'));
  });
});

describe('Phase 3B pending-decision authorization', () => {
  it('rejects stale, duplicate, and unauthorized decisions', () => {
    resetDecisionSeqForTests();
    const state = createInitialRulesState('tenball', { shooter: 1, stateVersion: 10 });
    const plan = planApplyOutcomes(state, [requestPushOutDecision(2, state)]);
    assert.equal(plan.ok, true);
    const pending = plan.pendingDecision;

    assert.equal(
      authorizePlayerDecision(plan.nextRulesState, {
        type: 'resolveDecision',
        decisionId: 'wrong',
        actorId: 2,
        option: 'accept-table',
        expectedStateVersion: plan.nextRulesState.stateVersion
      }).ok,
      false
    );

    assert.equal(
      authorizePlayerDecision(plan.nextRulesState, {
        type: 'resolveDecision',
        decisionId: pending.id,
        actorId: 1,
        option: 'accept-table',
        expectedStateVersion: plan.nextRulesState.stateVersion
      }).errors.includes('unauthorized-actor'),
      true
    );

    assert.equal(
      authorizePlayerDecision(plan.nextRulesState, {
        type: 'resolveDecision',
        decisionId: pending.id,
        actorId: 2,
        option: 'accept-table',
        expectedStateVersion: 1
      }).errors.includes('stale-state-version'),
      true
    );

    const ok = planAuthorizedDecision(
      plan.nextRulesState,
      {
        type: 'resolveDecision',
        decisionId: pending.id,
        actorId: 2,
        option: 'accept-table',
        expectedStateVersion: plan.nextRulesState.stateVersion
      },
      () => [switchShooter(2)]
    );
    assert.equal(ok.ok, true);
    assert.equal(ok.nextRulesState.pendingDecision, null);
    assert.equal(ok.nextRulesState.shooter, 2);

    // Duplicate against cleared state
    const dup = authorizePlayerDecision(ok.nextRulesState, {
      type: 'resolveDecision',
      decisionId: pending.id,
      actorId: 2,
      option: 'accept-table',
      expectedStateVersion: ok.nextRulesState.stateVersion
    });
    assert.equal(dup.ok, false);
    assert.ok(dup.errors.includes('no-pending-decision'));
  });
});

describe('Phase 3B nine-ball evaluateShot (shipping summaries)', () => {
  const rules = nineBallRules;

  it('legal break with no pocket → switch + push-out offer', () => {
    const state = rules.createInitialState({ phase: 'break', shooter: 1 });
    const outcomes = rules.evaluateShot(state, physical({
      objectCushionIds: [1, 2, 3, 4]
    }), { isBreakShot: true });
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.nextRulesState.shooter, 2);
    assert.equal(plan.nextRulesState.pushOut.available, true);
    assert.equal(plan.nextRulesState.phase, 'play');
  });

  it('scratch on break → foul, BIH, no push-out (CSI §3-4)', () => {
    const state = rules.createInitialState({ phase: 'break', shooter: 1 });
    const outcomes = rules.evaluateShot(state, physical({
      cueScratched: true,
      contactMade: true,
      firstBallHitId: 1,
      railAfterContact: true,
      objectCushionIds: [1, 2, 3, 4]
    }), { isBreakShot: true });
    assert.ok(outcomeTypes(outcomes).includes(OUTCOME_TYPES.FOUL));
    assert.ok(outcomeTypes(outcomes).includes(OUTCOME_TYPES.BALL_IN_HAND));
    assert.equal(outcomeTypes(outcomes).includes(OUTCOME_TYPES.PUSH_OUT_OFFER), false);
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.nextRulesState.shooter, 2);
    assert.equal(plan.nextRulesState.pushOut?.available, false);
  });

  it('money on break wins (9-ball)', () => {
    const state = rules.createInitialState({ phase: 'break', shooter: 1 });
    const balls = [
      { id: 1, pocketed: false, wasPocketedBeforeShot: false },
      { id: 9, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'top-left' }
    ];
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      objectCushionIds: [1, 2, 3, 4],
      firstBallHitId: 1
    }), { isBreakShot: true });
    assert.ok(outcomeTypes(outcomes).includes(OUTCOME_TYPES.RACK_WIN));
    assert.ok(hasEvent(outcomes, 'money-ball-win'));
  });

  it('scratch while pocketing the 9 spots the 9 and gives BIH — never a rack win (CSI 3-1 / 3-5)', () => {
    const state = rules.createInitialState({ phase: 'play', shooter: 1 });
    const balls = [
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((id) => ({
        id,
        pocketed: true,
        wasPocketedBeforeShot: true,
        visible: false
      })),
      {
        id: 9,
        pocketed: true,
        wasPocketedBeforeShot: false,
        visible: false,
        pocketedPocket: 'top-right'
      }
    ];
    const outcomes = rules.evaluateShot(state, physical({
      cueScratched: true,
      contactMade: true,
      firstBallHitId: 9,
      railAfterContact: true,
      objectCushionIds: [],
      table: { balls }
    }), {
      isBreakShot: false,
      lowestIdAtStrokeStart: 9
    });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.FOUL && o.code === 'scratch'));
    assert.ok(outcomes.some(
      (o) => o.type === OUTCOME_TYPES.SPOT_BALLS
        && o.reason === 'foul-with-money'
        && Array.isArray(o.ids)
        && o.ids.includes(9)
    ));
    assert.ok(outcomeTypes(outcomes).includes(OUTCOME_TYPES.BALL_IN_HAND));
    assert.ok(outcomeTypes(outcomes).includes(OUTCOME_TYPES.SWITCH_SHOOTER));
    assert.equal(outcomeTypes(outcomes).includes(OUTCOME_TYPES.RACK_WIN), false);
    assert.equal(outcomeTypes(outcomes).includes(OUTCOME_TYPES.GAME_LOSS), false);
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.nextRulesState.shooter, 2);
  });

  it('wrong ball first in play', () => {
    const state = rules.createInitialState({ phase: 'play', shooter: 1 });
    const outcomes = rules.evaluateShot(state, physical({
      firstBallHitId: 5,
      contactMade: true,
      railAfterContact: true
    }), {
      isBreakShot: false,
      lowestIdAtStrokeStart: 1
    });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.FOUL && o.code === 'wrong_ball_first'));
  });

  it('three-foul warning then loss', () => {
    const state = rules.createInitialState({
      phase: 'play',
      shooter: 1,
      consecutiveFouls: { 1: 1, 2: 0 },
      threeFoulWarned: { 1: false, 2: false }
    });
    const warnOut = rules.evaluateShot(state, physical({
      contactMade: false,
      firstBallHitId: null,
      railAfterContact: false
    }), { isBreakShot: false, lowestIdAtStrokeStart: 1 });
    assert.ok(warnOut.some((o) => o.type === OUTCOME_TYPES.WARNING));
    const afterWarn = planApplyOutcomes(state, warnOut);
    assert.equal(afterWarn.ok, true);
    assert.equal(afterWarn.nextRulesState.threeFoulWarned[1], true);
    assert.equal(afterWarn.nextRulesState.consecutiveFouls[1], 2);

    // Player 1 shoots again (incoming returned the table / new inning).
    const thirdFoulState = { ...afterWarn.nextRulesState, shooter: 1 };
    const lossOut = rules.evaluateShot(thirdFoulState, physical({
      contactMade: false,
      firstBallHitId: null,
      railAfterContact: false
    }), { isBreakShot: false, lowestIdAtStrokeStart: 1 });
    assert.ok(lossOut.some((o) => o.type === OUTCOME_TYPES.GAME_LOSS));
  });

  it('legal push-out requests decision and clears offer window', () => {
    const state = rules.createInitialState({
      phase: 'play',
      shooter: 1,
      pushOut: { available: true, pending: false }
    });
    const outcomes = rules.evaluateShot(state, physical({}), { isPushOutStroke: true });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.REQUEST_DECISION));
    assert.equal(
      outcomes.find((o) => o.type === OUTCOME_TYPES.REQUEST_DECISION).decision.kind,
      DECISION_KINDS.PUSH_OUT_ACCEPT_RETURN
    );
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.nextRulesState.pushOut.available, false);
  });

  it('first play shot after break clears push-out (not offered again)', () => {
    const breakState = rules.createInitialState({ phase: 'break', shooter: 1 });
    const afterBreak = planApplyOutcomes(
      breakState,
      rules.evaluateShot(breakState, physical({ objectCushionIds: [1, 2, 3, 4] }), { isBreakShot: true })
    );
    assert.equal(afterBreak.ok, true);
    assert.equal(afterBreak.nextRulesState.pushOut.available, true);

    const playState = afterBreak.nextRulesState;
    const afterPlay = planApplyOutcomes(
      playState,
      rules.evaluateShot(playState, physical({
        firstBallHitId: 1,
        contactMade: true,
        railAfterContact: true
      }), {
        isBreakShot: false,
        lowestIdAtStrokeStart: 1
      })
    );
    assert.equal(afterPlay.ok, true);
    assert.equal(afterPlay.nextRulesState.pushOut.available, false);
  });

  it('push-out scratch is foul', () => {
    const state = rules.createInitialState({ phase: 'play', shooter: 1 });
    const outcomes = rules.evaluateShot(state, physical({ cueScratched: true }), {
      isPushOutStroke: true
    });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.FOUL && o.code === 'scratch'));
  });
});

describe('Phase 3B ten-ball evaluateShot (shipping summaries)', () => {
  const rules = tenBallRules;

  it('illegal call requests decision', () => {
    const state = rules.createInitialState({ phase: 'play', shooter: 1 });
    const balls = [
      { id: 1, pocketed: false, wasPocketedBeforeShot: false },
      { id: 3, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'top-left' }
    ];
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      firstBallHitId: 1,
      contactMade: true,
      railAfterContact: true
    }), {
      isBreakShot: false,
      lowestIdAtStrokeStart: 1,
      call: { ballId: 1, pocketId: 'top-right' }
    });
    const dec = outcomes.find((o) => o.type === OUTCOME_TYPES.REQUEST_DECISION);
    assert.ok(dec);
    assert.equal(dec.decision.kind, DECISION_KINDS.ILLEGAL_POCKET_ACCEPT);
  });

  it('legal called money-ball wins', () => {
    const state = rules.createInitialState({ phase: 'play', shooter: 1 });
    const balls = [
      { id: 1, pocketed: true, wasPocketedBeforeShot: true },
      {
        id: 10,
        pocketed: true,
        wasPocketedBeforeShot: false,
        pocketedPocket: 'bottom-right'
      }
    ];
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      firstBallHitId: 10,
      contactMade: true,
      railAfterContact: true
    }), {
      isBreakShot: false,
      lowestIdAtStrokeStart: 10,
      call: { ballId: 10, pocketId: 'bottom-right' }
    });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.RACK_WIN));
  });

  it('money on break spots (no win on break)', () => {
    const state = rules.createInitialState({ phase: 'break', shooter: 1 });
    const balls = [
      { id: 1, pocketed: false, wasPocketedBeforeShot: false },
      {
        id: 10,
        pocketed: true,
        wasPocketedBeforeShot: false,
        pocketedPocket: 'top-left'
      }
    ];
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      firstBallHitId: 1,
      objectCushionIds: [1, 2, 3, 4]
    }), { isBreakShot: true });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.SPOT_BALLS));
    assert.ok(!outcomes.some((o) => o.type === OUTCOME_TYPES.RACK_WIN));
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.CONTINUE_SHOOTER));
  });

  it('applyDecision accept-table switches shooter', () => {
    const state = rules.createInitialState({ phase: 'play', shooter: 1 });
    const pendingPlan = planApplyOutcomes(state, [
      requestPushOutDecision(2, state)
    ]);
    const follow = rules.applyDecision(pendingPlan.nextRulesState, {
      kind: DECISION_KINDS.PUSH_OUT_ACCEPT_RETURN,
      choice: 'accept-table'
    });
    const next = planApplyOutcomes(
      { ...pendingPlan.nextRulesState, pendingDecision: null },
      follow
    );
    // use planApplyDecision
    const via = planApplyOutcomes(
      createInitialRulesState('tenball', {
        ...pendingPlan.nextRulesState,
        pendingDecision: null,
        shooter: 1
      }),
      follow
    );
    assert.equal(via.nextRulesState.shooter, 2);
    void next;
  });
});

describe('Phase 3B evaluateRotationShot shared', () => {
  it('no contact foul in play', () => {
    const state = createInitialRulesState('nineball', { phase: 'play', shooter: 1 });
    const outcomes = evaluateRotationShot(state, physical({
      contactMade: false,
      firstBallHitId: null,
      railAfterContact: false,
      cueScratched: false
    }), {
      isBreakShot: false,
      isPushOutStroke: false,
      disciplineFamily: 'rotation',
      lowestIdAtStrokeStart: 1,
      moneyBall: 9,
      callShot: false,
      winOnBreak: true,
      allowPushOut: true,
      threeFoulRule: true
    });
    assert.ok(outcomes.some((o) => o.code === 'no_contact'));
  });
});
