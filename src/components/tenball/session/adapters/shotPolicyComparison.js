/**
 * Phase 4E/4F.1 — shipping vs session shot-execution policy comparison.
 */

export const SHOT_POLICY_COMPARISON_VERSION = '4f.2';

/**
 * Shipping source: SimplePoolGame.handleShoot + ShotTimingMeter + computerOpponent.
 * Session: shipping-local (parity) + local-deterministic (harness).
 */
export function describeShippingVsSessionShotPolicy() {
  return {
    version: SHOT_POLICY_COMPARISON_VERSION,
    shippingHuman: {
      path: 'ShotTimingMeter → timingErrorFromOffset → handleShoot(timingOffset)',
      timingMeter: 'presentation; difficulty/skillLevel affect hz/sweetHalf only',
      aimAssistance: 'presentation; mutates aimAngle before shoot',
      randomJitterOutsideSweet: true,
      randomSamplesOutsideSweet: 2,
      constants: ['SHOT_ANGLE_JITTER', 'SHOT_POWER_JITTER', 'MAX_SHOT_SPEED'],
      english: 'englishFromControl'
    },
    shippingComputer: {
      path: 'planComputerShot (aim miss) → handleShoot CPU jitter 0.15 × random ×2',
      timingMeter: false,
      plannerNoise: 'withAimMiss / break side — once in planner, not again in policy'
    },
    sessionShippingLocal: {
      profile: 'shipping-local',
      mirrorsHandleShoot: true,
      injectableRng: true,
      suitableForLocalProductionAuthority: true,
      phase5SeedRef: null
    },
    sessionTemporary: {
      profile: 'local-deterministic',
      randomJitter: false,
      suitableForProductionAuthority: false,
      note: 'Retained for harnesses / regression'
    },
    approvedBehaviorDifferences: [
      'BIH commit rejects overlaps (shipping lax) — intentional 4F.1',
      'Foul cue restore uses free-position search (shipping fixed 100,150) — intentional 4F.1'
    ],
    strikeKindTrust: {
      owner: 'players[].controller at session construction',
      commandPayloadStrikeKind: 'stripped / ignored',
      difficultyOwner: 'presentation meter params (skillLevel) → timingOffset input',
      aimAssistanceOwner: 'presentation before intent.angle'
    },
    adaptersMustNot: [
      'supply vx/vy as player intent',
      'supply authoritative strikeKind',
      'bypass validateShotIntent / resolveStrikeFromIntent',
      'mutate table/rules directly',
      'double-apply planner aim error in strike policy'
    ]
  };
}
