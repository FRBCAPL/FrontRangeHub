/**
 * Discipline rules registry.
 */
import nineBallRules from './nineBall.js';
import tenBallRules from './tenBall.js';

const REGISTRY = Object.freeze({
  nineball: nineBallRules,
  tenball: tenBallRules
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
