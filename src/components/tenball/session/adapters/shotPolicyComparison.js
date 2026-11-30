/**
 * Phase 4E — shipping vs session shot-execution policy comparison.
 * Does not redesign AI or implement Phase 5 seeded RNG.
 */

export const SHOT_POLICY_COMPARISON_VERSION = '4e.1';

/**
 * Documented differences for Phase 4F cutover planning.
 * Shipping source: SimplePoolGame.handleShoot + shotTimingDifficulty + computerOpponent.
 * Session source: shotPolicyBoundary local-deterministic.
 */
export function describeShippingVsSessionShotPolicy() {
  return {
    version: SHOT_POLICY_COMPARISON_VERSION,
    shippingHuman: {
      path: 'SimplePoolGame.handleShoot(timingOffset)',
      timingMeter: true,
      randomJitterOutsideSweet: true,
      constants: ['SHOT_ANGLE_JITTER', 'SHOT_POWER_JITTER', 'MAX_SHOT_SPEED'],
      english: 'englishFromControl'
    },
    shippingComputer: {
      path: 'planComputerShot → handleShoot without meter',
      timingMeter: false,
      randomJitter: 'fixed 0.15 scale × SHOT_*_JITTER × Math.random',
      plannerNoise: 'withAimMiss / break side Math.random inside computerOpponent'
    },
    sessionTemporary: {
      profile: 'local-deterministic',
      timingCurves: 'same banding as human host WITHOUT Math.random terms',
      randomJitter: false,
      suitableForProductionAuthority: false,
      note: 'Acceptable for isolated engine tests; must not cut over unchanged in 4F'
    },
    phase4FPlan: [
      'Add authority-owned policy profile that mirrors shipping human + CPU jitter semantics',
      'Keep RNG ownership in session (not client); Phase 5 adds seedRef / reproducibility',
      'Until then, adapters may run local-deterministic for harnesses only',
      'Do not dual-run shipping host settle and session settle on the same live game'
    ],
    adaptersMustNot: [
      'supply vx/vy as player intent',
      'bypass validateShotIntent / resolveStrikeFromIntent',
      'mutate table/rules directly'
    ]
  };
}
