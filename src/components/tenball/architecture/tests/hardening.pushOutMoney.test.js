/**
 * Play Pool — Correctness and Multiplayer Hardening.
 * H6: a money ball pocketed on a legal push-out is spotted in Nine Ball and Ten Ball.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createPhysicalShotResult,
  nineBallRules,
  tenBallRules,
  planApplyOutcomes,
  OUTCOME_TYPES,
  DECISION_KINDS
} from '../../rules/index.js';
import { applyTablePlacement } from '../../session/tablePlacement.js';
import { deriveTablePatchFromOutcomes } from '../../session/settleBoundary.js';
import { prepareDecisionSettlement } from '../../session/decisionSettlement.js';

function pushOutPhysical(moneyBall, { scratch = false, extraPocketed = [] } = {}) {
  const pocketed = new Set([moneyBall, ...extraPocketed]);
  return createPhysicalShotResult({
    physicsEngineVersion: '2a.0.0',
    cueScratched: scratch,
    firstBallHitId: 1,
    contactMade: true,
    railAfterContact: true,
    objectCushionIds: [1],
    table: {
      balls: [1, 2, 3, 9, 10].map((id) => ({
        id,
        pocketed: pocketed.has(id),
        wasPocketedBeforeShot: false,
        pocketedPocket: pocketed.has(id) ? 'top-right' : null
      }))
    }
  });
}

function pushOutState(rules) {
  return rules.createInitialState({
    phase: 'play',
    shooter: 1,
    pushOut: { available: true, pending: false }
  });
}

function spotOutcomes(outcomes, moneyBall) {
  return outcomes.filter((o) => o.type === OUTCOME_TYPES.SPOT_BALLS && (o.ids || []).includes(moneyBall));
}

for (const [name, rules, moneyBall] of [['Nine Ball', nineBallRules, 9], ['Ten Ball', tenBallRules, 10]]) {
  describe(`H6 ${name} legal push-out money-ball spotting`, () => {
    it('spots the money ball when a legal push-out pockets it and requests the decision', () => {
      const state = pushOutState(rules);
      const outcomes = rules.evaluateShot(state, pushOutPhysical(moneyBall), { isPushOutStroke: true });
      assert.equal(spotOutcomes(outcomes, moneyBall).length, 1);
      assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.REQUEST_DECISION));
      assert.equal(outcomes.some((o) => o.type === OUTCOME_TYPES.RACK_WIN), false);
      assert.equal(outcomes.some((o) => o.type === OUTCOME_TYPES.FOUL), false);

      const plan = planApplyOutcomes(state, outcomes);
      assert.equal(plan.ok, true, JSON.stringify(plan.errors));
      assert.equal(plan.nextRulesState.pendingDecision?.kind, DECISION_KINDS.PUSH_OUT_ACCEPT_RETURN);
      assert.equal(plan.nextRulesState.pushOut.available, false);

      const patch = deriveTablePatchFromOutcomes(outcomes);
      assert.ok((patch.spotIds || []).includes(moneyBall), JSON.stringify(patch));
    });

    for (const choice of ['accept-table', 'return-shot']) {
      it(`keeps the spotted money ball after the incoming player chooses ${choice}`, () => {
        const state = pushOutState(rules);
        const shot = planApplyOutcomes(
          state,
          rules.evaluateShot(state, pushOutPhysical(moneyBall), { isPushOutStroke: true })
        );
        assert.equal(shot.ok, true);
        const table = {
          cueBall: { x: 150, y: 150, visible: true, pocketed: false },
          balls: [1, 2, 3, 9, 10].map((id, i) => ({
            id,
            x: 200 + i * 40,
            y: 120,
            pocketed: id === moneyBall,
            visible: id !== moneyBall,
            wasPocketedBeforeShot: false
          }))
        };
        const placed = applyTablePlacement({
          table,
          tablePatch: deriveTablePatchFromOutcomes(
            rules.evaluateShot(state, pushOutPhysical(moneyBall), { isPushOutStroke: true })
          ),
          discipline: rules.discipline || (moneyBall === 9 ? 'nineball' : 'tenball')
        });
        assert.equal(placed.ok, true, JSON.stringify(placed.errors));
        const spotted = placed.table.balls.find((b) => b.id === moneyBall);
        assert.equal(spotted.pocketed, false);
        assert.notEqual(spotted.visible, false);

        const decision = prepareDecisionSettlement({
          rulesState: shot.nextRulesState,
          table: placed.table,
          discipline: moneyBall === 9 ? 'nineball' : 'tenball',
          command: {
            decisionId: shot.nextRulesState.pendingDecision.id,
            actorId: shot.nextRulesState.pendingDecision.toPlayer,
            option: choice
          },
          applyDecision: (s, d) => rules.applyDecision(s, d)
        });
        assert.equal(decision.ok, true, JSON.stringify(decision.errors));
        const after = decision.proposal.nextTable.balls.find((b) => b.id === moneyBall);
        assert.equal(after.pocketed, false);
        assert.notEqual(after.visible, false);
        assert.equal(decision.proposal.nextRulesState.pendingDecision || null, null);
        if (choice === 'accept-table') assert.equal(decision.proposal.nextRulesState.shooter, 2);
        if (choice === 'return-shot') assert.equal(decision.proposal.nextRulesState.shooter, 1);
      });
    }

    it('does not spot a money ball that stayed on the table', () => {
      const state = pushOutState(rules);
      const outcomes = rules.evaluateShot(state, pushOutPhysical(-1), { isPushOutStroke: true });
      assert.equal(spotOutcomes(outcomes, moneyBall).length, 0);
      assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.REQUEST_DECISION));
    });

    it('keeps foul handling and money-ball spotting on a push-out scratch', () => {
      const state = pushOutState(rules);
      const outcomes = rules.evaluateShot(
        state,
        pushOutPhysical(moneyBall, { scratch: true }),
        { isPushOutStroke: true }
      );
      assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.FOUL));
      assert.ok(outcomes.some((o) => o.type === OUTCOME_TYPES.BALL_IN_HAND));
      assert.equal(spotOutcomes(outcomes, moneyBall).length, 1);
      assert.equal(outcomes.some((o) => o.type === OUTCOME_TYPES.REQUEST_DECISION), false);
      const plan = planApplyOutcomes(state, outcomes);
      assert.equal(plan.ok, true);
      assert.equal(plan.nextRulesState.shooter, 2);
    });
  });
}
