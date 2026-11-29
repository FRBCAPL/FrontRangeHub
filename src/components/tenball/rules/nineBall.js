/**
 * 9-Ball discipline rules — Phase 3B.
 */
import { createInitialRulesState } from './contracts.js';
import { evaluateRotationShot, applyRotationDecision } from './common/rotation.js';
import { getGameRules, GAME_NINE } from '../gameRules.js';

const cfg = getGameRules(GAME_NINE);

export const nineBallRules = {
  id: GAME_NINE,
  rulesetVersion: 'behavior-shipping',
  config: {
    moneyBall: cfg.moneyBall,
    callShot: cfg.callShot,
    winOnBreak: cfg.winOnBreak,
    pushOut: cfg.pushOut,
    threeFoulRule: cfg.threeFoulRule
  },
  createInitialState(partial = {}) {
    return createInitialRulesState('nineball', {
      ...partial,
      rotation: {
        moneyBall: cfg.moneyBall,
        winOnBreak: cfg.winOnBreak,
        callShot: false
      }
    });
  },
  evaluateShot(state, physical, ctx = {}) {
    return evaluateRotationShot(state, physical, {
      disciplineFamily: 'rotation',
      moneyBall: cfg.moneyBall,
      callShot: false,
      winOnBreak: true,
      allowPushOut: cfg.pushOut !== false,
      threeFoulRule: cfg.threeFoulRule !== false,
      ...ctx
    });
  },
  applyDecision(state, decision) {
    return applyRotationDecision(state, decision, { moneyBall: cfg.moneyBall });
  }
};

export default nineBallRules;
