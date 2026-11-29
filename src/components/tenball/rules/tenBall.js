/**
 * 10-Ball discipline rules — Phase 3B.
 */
import { createInitialRulesState } from './contracts.js';
import { evaluateRotationShot, applyRotationDecision } from './common/rotation.js';
import { getGameRules, GAME_TEN } from '../gameRules.js';

const cfg = getGameRules(GAME_TEN);

export const tenBallRules = {
  id: GAME_TEN,
  rulesetVersion: 'behavior-shipping',
  config: {
    moneyBall: cfg.moneyBall,
    callShot: cfg.callShot,
    winOnBreak: cfg.winOnBreak,
    pushOut: cfg.pushOut,
    threeFoulRule: cfg.threeFoulRule
  },
  createInitialState(partial = {}) {
    return createInitialRulesState('tenball', {
      ...partial,
      rotation: {
        moneyBall: cfg.moneyBall,
        winOnBreak: false,
        callShot: true
      }
    });
  },
  evaluateShot(state, physical, ctx = {}) {
    return evaluateRotationShot(state, physical, {
      disciplineFamily: 'rotation',
      moneyBall: cfg.moneyBall,
      callShot: true,
      winOnBreak: false,
      allowPushOut: cfg.pushOut !== false,
      threeFoulRule: cfg.threeFoulRule !== false,
      ...ctx
    });
  },
  applyDecision(state, decision) {
    return applyRotationDecision(state, decision, { moneyBall: cfg.moneyBall });
  }
};

export default tenBallRules;
