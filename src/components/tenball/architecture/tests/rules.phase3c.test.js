/**
 * Phase 3C — 8-ball rules + settlement-fault guard + foul presentation mapping.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createPhysicalShotResult,
  createInitialRulesState,
  planApplyOutcomes,
  planAuthorizedDecision,
  eightBallRules,
  evaluateEightBallShot,
  createSettlementFault,
  isSettlementLocked,
  settlementFaultTip,
  buildFoulInstruction,
  OUTCOME_TYPES,
  switchShooter,
  ballInHand,
  authorizePlayerDecision,
  requestPushOutDecision
} from '../../rules/index.js';
import {
  GROUP_SOLIDS,
  eightPocketOutcome,
  assignGroupsFromShot,
  legalObjectBallIds,
  tableIsOpen
} from '../../eightBallLogic.js';

function physical(partial = {}) {
  const balls = partial.table?.balls || [
    ...[1, 2, 3, 4, 5, 6, 7].map((id) => ({
      id, pocketed: false, wasPocketedBeforeShot: false, visible: true
    })),
    { id: 8, pocketed: false, wasPocketedBeforeShot: false, visible: true },
    ...[9, 10, 11, 12, 13, 14, 15].map((id) => ({
      id, pocketed: false, wasPocketedBeforeShot: false, visible: true
    }))
  ];
  return createPhysicalShotResult({
    physicsEngineVersion: '2a.0.0',
    cueScratched: false,
    firstBallHitId: 1,
    contactMade: true,
    railAfterContact: true,
    objectCushionIds: [1, 2, 3, 4],
    ...partial,
    table: { balls, ...(partial.table || {}) }
  });
}

describe('Phase 3B carry-forward — settlement fault', () => {
  it('fault locks shooting and preserves diagnostics without mutating prior state', () => {
    const prior = createInitialRulesState('eightball', { shooter: 1 });
    const before = JSON.stringify(prior);
    const fault = createSettlementFault({
      errors: ['contradictory-turn-control'],
      rulesStateBefore: prior,
      outcomes: [switchShooter(2), switchShooter(1)],
      disciplineId: 'eightball'
    });
    assert.equal(isSettlementLocked(fault), true);
    assert.equal(JSON.stringify(prior), before);
    assert.ok(settlementFaultTip(fault).includes('Restart rack'));
    assert.deepEqual(fault.diagnostic.errors, ['contradictory-turn-control']);
  });

  it('pending-decision auth still rejects stale/unauthorized', () => {
    const state = createInitialRulesState('tenball', { shooter: 1, stateVersion: 3 });
    const plan = planApplyOutcomes(state, [requestPushOutDecision(2, state)]);
    assert.equal(plan.ok, true);
    const bad = authorizePlayerDecision(plan.nextRulesState, {
      type: 'resolveDecision',
      decisionId: plan.pendingDecision.id,
      actorId: 1,
      option: 'accept-table',
      expectedStateVersion: plan.nextRulesState.stateVersion
    });
    assert.equal(bad.ok, false);
    assert.ok(bad.errors.includes('unauthorized-actor'));
  });
});

describe('Phase 3C foul presentation mapping', () => {
  it('rotation wrong-ball tip names the required ball and BIH', () => {
    const instr = buildFoulInstruction({
      foulCode: 'wrong_ball_first',
      family: 'rotation',
      fouledName: 'Alex',
      incomingName: 'Blake',
      nextBallId: 3
    });
    assert.ok(instr.foulTip.includes('3-ball'));
    assert.ok(instr.foulTip.includes('ball in hand'));
    assert.equal(instr.foulReason.includes('3-ball'), true);
  });

  it('8-ball scratch tip includes BIH anywhere', () => {
    const instr = buildFoulInstruction({
      foulCode: 'scratch',
      family: 'eightball',
      fouledName: 'Alex',
      incomingName: 'Blake',
      tableOpen: true
    });
    assert.ok(instr.foulTip.includes('ball in hand anywhere'));
  });

  it('rotation scratch with spotted money ball says it is not a win', () => {
    const instr = buildFoulInstruction({
      foulCode: 'scratch',
      family: 'rotation',
      fouledName: 'You',
      incomingName: 'Computer',
      spottedMoneyBallId: 9
    });
    assert.ok(instr.foulTip.includes('9-ball is spotted'));
    assert.ok(instr.foulTip.includes('not a win'));
    assert.ok(instr.foulTip.includes('Computer has ball in hand'));
  });

  it('8-ball illegal break tip has re-rack choice and no BIH', () => {
    const instr = buildFoulInstruction({
      foulCode: 'break_insufficient_cushions',
      family: 'eightball',
      fouledName: 'Alex',
      incomingName: 'Blake',
      illegalBreak: true
    });
    assert.ok(instr.foulTip.includes('re-rack') || instr.foulTip.includes('who breaks'));
    assert.ok(instr.foulTip.includes('No ball in hand'));
    assert.ok(!instr.handLine.toLowerCase().includes('ball in hand'));
  });

  it('One Pocket no-rail tip names fouler for the spot, not the incoming seat', () => {
    const instr = buildFoulInstruction({
      foulCode: 'no_rail_contact',
      family: 'onepocket',
      fouledName: 'SeatTwo',
      incomingName: 'SeatOne'
    });
    assert.ok(instr.foulTip.includes('SeatTwo'), 'tip must name the fouler');
    assert.ok(instr.foulTip.includes('Spot one ball for SeatTwo'));
    assert.ok(instr.foulTip.includes('SeatOne accepts'));
    assert.ok(instr.handLine.includes('SeatTwo fouled'));
    assert.ok(instr.handLine.includes('SeatOne to shoot'));
    // Must not look like SeatOne committed the foul via bare "SeatOne's shot"
    assert.ok(!instr.handLine.includes("SeatOne's shot"));
  });
});

describe('Phase 3C eightBallLogic remains source of truth', () => {
  it('eightBallRules.helpers re-exports the same eightPocketOutcome', () => {
    assert.equal(eightBallRules.helpers.eightPocketOutcome, eightPocketOutcome);
    assert.equal(eightBallRules.helpers.assignGroupsFromShot, assignGroupsFromShot);
    assert.equal(eightBallRules.helpers.legalObjectBallIds, legalObjectBallIds);
  });
});

describe('Phase 3C eight-ball evaluateShot (shipping summaries)', () => {
  const rules = eightBallRules;

  it('open-table legal pocket assigns groups and continues', () => {
    const state = rules.createInitialState({ phase: 'play', shooter: 1 });
    const before = physical().table.balls;
    const legalAtStroke = legalObjectBallIds(before, { 1: null, 2: null }, 1);
    assert.ok(legalAtStroke.includes(3));
    const balls = before.map((b) => (
      b.id === 3
        ? { ...b, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'top-left' }
        : b
    ));
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      firstBallHitId: 3
    }), {
      isBreakShot: false,
      call: { ballId: 3, pocketId: 'top-left' },
      legalObjectIdsAtStrokeStart: legalAtStroke
    });
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.nextRulesState.eight.groups[1], GROUP_SOLIDS);
    assert.equal(plan.nextRulesState.shooter, 1);
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.EVENT && o.event?.type === 'group-assigned'));
  });

  it('open-table play without stamped legal ids does not wrong-ball foul (session path)', () => {
    // GameSession settle historically passed null legalObjectIdsAtStrokeStart.
    const state = rules.createInitialState({ phase: 'play', shooter: 1 });
    const before = physical().table.balls;
    const balls = before.map((b) => (
      b.id === 5
        ? { ...b, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'top-right' }
        : b
    ));
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      firstBallHitId: 5,
      contactMade: true,
      railAfterContact: true
    }), {
      isBreakShot: false,
      call: { ballId: 5, pocketId: 'top-right' }
      // intentionally omit legalObjectIdsAtStrokeStart
    });
    assert.equal(
      outcomes.some((o) => o.type === OUTCOME_TYPES.FOUL && o.code === 'wrong_ball_first'),
      false
    );
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.nextRulesState.eight.groups[1], GROUP_SOLIDS);
  });

  it('wrong ball first fouls with BIH', () => {
    const state = rules.createInitialState({
      phase: 'play',
      shooter: 1,
      eight: { groups: { 1: GROUP_SOLIDS, 2: 'stripes' } }
    });
    const balls = physical().table.balls;
    const legal = legalObjectBallIds(balls, state.eight.groups, 1);
    const outcomes = rules.evaluateShot(state, physical({
      firstBallHitId: 9,
      contactMade: true,
      railAfterContact: true
    }), {
      isBreakShot: false,
      legalObjectIdsAtStrokeStart: legal,
      call: { ballId: 1, pocketId: 'top-left' }
    });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.FOUL && o.code === 'wrong_ball_first'));
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.BALL_IN_HAND));
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.nextRulesState.shooter, 2);
  });

  it('early eight is loss', () => {
    const state = rules.createInitialState({
      phase: 'play',
      shooter: 1,
      eight: { groups: { 1: GROUP_SOLIDS, 2: 'stripes' } }
    });
    const balls = physical().table.balls.map((b) => (
      b.id === 8
        ? { ...b, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'top-left' }
        : b
    ));
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      firstBallHitId: 1
    }), {
      isBreakShot: false,
      call: { ballId: 8, pocketId: 'top-left' },
      legalObjectIdsAtStrokeStart: [1, 2, 3, 4, 5, 6, 7]
    });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.GAME_LOSS));
    assert.equal(outcomes.find((o) => o.type === OUTCOME_TYPES.GAME_LOSS).reason, 'early-eight');
  });

  it('legal eight win when on eight and called pocket', () => {
    const state = rules.createInitialState({
      phase: 'play',
      shooter: 1,
      eight: { groups: { 1: GROUP_SOLIDS, 2: 'stripes' } }
    });
    const balls = physical().table.balls.map((b) => {
      if (b.id >= 1 && b.id <= 7) {
        return { ...b, pocketed: true, wasPocketedBeforeShot: true, visible: false };
      }
      if (b.id === 8) {
        return { ...b, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'bottom-right' };
      }
      return b;
    });
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      firstBallHitId: 8,
      contactMade: true,
      railAfterContact: true
    }), {
      isBreakShot: false,
      call: { ballId: 8, pocketId: 'bottom-right' },
      legalObjectIdsAtStrokeStart: [8]
    });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.RACK_WIN));
  });

  it('8 on break spots', () => {
    const state = rules.createInitialState({ phase: 'break', shooter: 1 });
    const balls = physical().table.balls.map((b) => (
      b.id === 8
        ? { ...b, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'top-left' }
        : b
    ));
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      firstBallHitId: 1,
      objectCushionIds: [1, 2, 3, 4]
    }), { isBreakShot: true });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.SPOT_BALLS));
    assert.ok(!outcomes.some((o) => o.type === OUTCOME_TYPES.RACK_WIN));
  });

  it('missed call ends inning without decision card', () => {
    const state = rules.createInitialState({
      phase: 'play',
      shooter: 1,
      eight: { groups: { 1: GROUP_SOLIDS, 2: 'stripes' } }
    });
    const balls = physical().table.balls.map((b) => (
      b.id === 2
        ? { ...b, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'top-left' }
        : b
    ));
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      firstBallHitId: 1
    }), {
      isBreakShot: false,
      call: { ballId: 1, pocketId: 'top-right' },
      legalObjectIdsAtStrokeStart: [1, 2, 3, 4, 5, 6, 7]
    });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.SWITCH_SHOOTER));
    assert.ok(!outcomes.some((o) => o.type === OUTCOME_TYPES.REQUEST_DECISION));
  });

  it('declared pocket safety ends inning even when own ball is made (balls stay down)', () => {
    const state = rules.createInitialState({
      phase: 'play',
      shooter: 1,
      eight: { groups: { 1: GROUP_SOLIDS, 2: 'stripes' } }
    });
    const balls = physical().table.balls.map((b) => (
      b.id === 3
        ? { ...b, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'top-left' }
        : b
    ));
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      firstBallHitId: 3,
      contactMade: true,
      railAfterContact: true
    }), {
      isBreakShot: false,
      safetyCalled: true,
      legalObjectIdsAtStrokeStart: [1, 2, 3, 4, 5, 6, 7]
    });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.SWITCH_SHOOTER));
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.EVENT && o.event?.type === 'safety-eight'));
    assert.ok(!outcomes.some((o) => o.type === OUTCOME_TYPES.CONTINUE_SHOOTER));
    assert.ok(!outcomes.some((o) => o.type === OUTCOME_TYPES.EVENT && o.event?.type === 'group-assigned'));
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.nextRulesState.shooter, 2);
  });

  it('open-table safety that pockets a stripe does not assign groups', () => {
    const state = rules.createInitialState({
      phase: 'play',
      shooter: 1,
      eight: { groups: { 1: null, 2: null } }
    });
    const balls = physical().table.balls.map((b) => (
      b.id === 10
        ? { ...b, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'bottom-left' }
        : b
    ));
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      firstBallHitId: 10,
      contactMade: true,
      railAfterContact: true
    }), {
      isBreakShot: false,
      safetyCalled: true,
      legalObjectIdsAtStrokeStart: [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15]
    });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.SWITCH_SHOOTER));
    assert.ok(!outcomes.some((o) => o.type === OUTCOME_TYPES.EVENT && o.event?.type === 'group-assigned'));
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(tableIsOpen(plan.nextRulesState.eight.groups), true);
  });

  it('legal break with no pocket switches and opens table', () => {
    const state = rules.createInitialState({ phase: 'break', shooter: 1 });
    assert.equal(tableIsOpen(state.eight.groups), true);
    const outcomes = evaluateEightBallShot(state, physical({
      objectCushionIds: [1, 2, 3, 4]
    }), { isBreakShot: true });
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.nextRulesState.phase, 'play');
    assert.equal(plan.nextRulesState.shooter, 2);
  });

  it('legal break that pockets stripes keeps table open (no group assign)', () => {
    const state = rules.createInitialState({ phase: 'break', shooter: 1 });
    const balls = physical().table.balls.map((b) => (
      (b.id === 9 || b.id === 11)
        ? { ...b, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'top-left' }
        : b
    ));
    const outcomes = evaluateEightBallShot(state, physical({
      table: { balls },
      objectCushionIds: [1, 2, 3, 4],
      firstBallHitId: 1
    }), { isBreakShot: true });
    assert.ok(!outcomes.some((o) => o.type === OUTCOME_TYPES.EVENT && o.event?.type === 'group-assigned'));
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.CONTINUE_SHOOTER));
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.nextRulesState.phase, 'play');
    assert.equal(plan.nextRulesState.shooter, 1);
    assert.equal(tableIsOpen(plan.nextRulesState.eight.groups), true);
    assert.equal(plan.nextRulesState.pushOut?.available, false);
  });

  it('illegal break requests re-rack choice without ball in hand (CSI 2-3-3)', () => {
    const state = rules.createInitialState({ phase: 'break', shooter: 1 });
    const outcomes = evaluateEightBallShot(state, physical({
      objectCushionIds: [1, 2],
      contactMade: true,
      firstBallHitId: 1
    }), { isBreakShot: true });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.FOUL && o.detail?.illegalBreak));
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.REQUEST_DECISION));
    assert.ok(!outcomes.some((o) => o.type === OUTCOME_TYPES.BALL_IN_HAND));
    const plan = planApplyOutcomes(state, outcomes);
    assert.equal(plan.ok, true);
    assert.equal(plan.awaitingDecision, true);
    assert.equal(plan.pendingDecision.kind, 'illegal-break-rerack');
    assert.equal(plan.pendingDecision.toPlayer, 2);
    assert.deepEqual(plan.pendingDecision.options, ['incoming-breaks', 'original-breaks']);
    assert.ok(!plan.tableHints?.some((h) => h.kind === 'ball-in-hand-placement'));
  });

  it('illegal break with scratch still has no BIH — re-rack takes precedence', () => {
    const state = rules.createInitialState({ phase: 'break', shooter: 1 });
    const outcomes = evaluateEightBallShot(state, physical({
      objectCushionIds: [],
      cueScratched: true,
      contactMade: true,
      firstBallHitId: 1
    }), { isBreakShot: true });
    assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.REQUEST_DECISION));
    assert.ok(!outcomes.some((o) => o.type === OUTCOME_TYPES.BALL_IN_HAND));
  });

  it('resolving illegal-break decision re-racks without BIH', () => {
    const state = rules.createInitialState({ phase: 'break', shooter: 1 });
    const outcomes = evaluateEightBallShot(state, physical({
      objectCushionIds: [1]
    }), { isBreakShot: true });
    const pendingPlan = planApplyOutcomes(state, outcomes);
    assert.equal(pendingPlan.ok, true);
    const applied = planAuthorizedDecision(
      pendingPlan.nextRulesState,
      {
        type: 'resolveDecision',
        decisionId: pendingPlan.pendingDecision.id,
        actorId: 2,
        option: 'incoming-breaks',
        expectedStateVersion: pendingPlan.nextRulesState.stateVersion
      },
      (decision) => rules.applyDecision(pendingPlan.nextRulesState, {
        ...decision,
        payload: { ...(pendingPlan.pendingDecision.payload || {}) }
      })
    );
    assert.equal(applied.ok, true);
    assert.equal(applied.nextRulesState.phase, 'break');
    assert.equal(applied.nextRulesState.shooter, 2);
    assert.equal(applied.nextRulesState.pendingDecision, null);
    assert.ok(!applied.tableHints?.some((h) => h.kind === 'ball-in-hand-placement'));
    assert.ok(applied.tableHints?.some((h) => h.kind === 'rerack'));
  });

  it('scratch on eight is loss', () => {
    const state = rules.createInitialState({
      phase: 'play',
      shooter: 1,
      eight: { groups: { 1: GROUP_SOLIDS, 2: 'stripes' } }
    });
    const balls = physical().table.balls.map((b) => {
      if (b.id >= 1 && b.id <= 7) {
        return { ...b, pocketed: true, wasPocketedBeforeShot: true, visible: false };
      }
      if (b.id === 8) {
        return { ...b, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'top-left' };
      }
      return b;
    });
    const outcomes = rules.evaluateShot(state, physical({
      table: { balls },
      cueScratched: true,
      firstBallHitId: 8,
      contactMade: true,
      railAfterContact: true
    }), {
      isBreakShot: false,
      call: { ballId: 8, pocketId: 'top-left' },
      legalObjectIdsAtStrokeStart: [8]
    });
    const loss = outcomes.find((o) => o.type === OUTCOME_TYPES.GAME_LOSS);
    assert.ok(loss);
    assert.equal(loss.reason, 'scratch-on-eight');
  });
});

describe('Phase 3C invalid BIH/switch still rejected for eight batches', () => {
  it('rejects contradictory BIH', () => {
    const plan = planApplyOutcomes(
      createInitialRulesState('eightball'),
      [switchShooter(2), ballInHand(1, 'anywhere')]
    );
    assert.equal(plan.ok, false);
  });
});
