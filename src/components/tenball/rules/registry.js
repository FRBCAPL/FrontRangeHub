/**
 * Discipline rules registry.
 */
import nineBallRules from './nineBall.js';
import tenBallRules from './tenBall.js';
import eightBallRules from './eightBall.js';
import onePocketRules from './onePocket.js';
import straightPoolRules from './straightPool.js';

const REGISTRY = Object.freeze({
  nineball: nineBallRules,
  tenball: tenBallRules,
  eightball: eightBallRules,
  onepocket: onePocketRules,
  straightpool: straightPoolRules
});

/**
 * @param {string} disciplineId
 */
export function getDisciplineRules(disciplineId) {
  const mod = REGISTRY[disciplineId];
  if (!mod) {
    throw new Error(`No rules module for discipline: ${disciplineId}`);
  }
  return mod;
}

export function listDisciplineRules() {
  return Object.keys(REGISTRY);
}
