/**
 * Phase 4F.2 — presentation concern → session/bridge mapping inventory.
 */
export const PRESENTATION_INVENTORY_VERSION = '4f.2';

export function describePresentationInventory() {
  return {
    version: PRESENTATION_INVENTORY_VERSION,
    mapping: [
      { concern: 'Canvas table and balls', source: 'getRenderProjection / getRenderTable', status: 'supported' },
      { concern: 'Cue stick and aiming', source: 'presentation-only (aim angle outside session)', status: 'presentation-local' },
      { concern: 'Trajectory prediction', source: 'read-only copy of render table', status: 'presentation-local' },
      { concern: 'Power and timing meters', source: 'presentation → powerOffset + timingOffset on intent', status: 'supported-via-adapter' },
      { concern: 'English controls', source: 'intent.english / englishDirection', status: 'supported-via-adapter' },
      { concern: 'Touch and mouse interaction', source: 'presentation → PLACE_CUE / intent', status: 'supported-via-adapter' },
      { concern: 'Called-ball / pocket highlights', source: 'gameplayProjection.call + SET_CALL', status: 'supported' },
      { concern: 'BIH dragging / kitchen', source: 'previewCuePlacement + PLACE_CUE', status: 'supported' },
      { concern: 'Current shooter', source: 'gameplayProjection.shooter', status: 'supported' },
      { concern: 'Player groups (8-ball)', source: 'gameplayProjection.eightGroups', status: 'supported' },
      { concern: 'One Pocket pockets / scores', source: 'gameplayProjection.onePocket / scores', status: 'supported' },
      { concern: 'Three-foul warnings', source: 'SETTLEMENT_COMMITTED outcomes → eventPresentation', status: 'supported' },
      { concern: 'Push-out availability', source: 'gameplayProjection.pushOutAvailable + decision', status: 'supported' },
      { concern: 'Illegal-shot / illegal-break decisions', source: 'DECISION_REQUIRED + pendingDecision', status: 'supported' },
      { concern: 'Coaching tips / foul explanations', source: 'mapEventToPresentation + buildFoulInstruction', status: 'supported' },
      { concern: 'Foul notices / splash', source: 'presentation plans from events', status: 'supported' },
      { concern: 'Audio hooks', source: 'none in SimplePoolGame today', status: 'n/a-shipping' },
      { concern: 'Game / match scores', source: 'gameplayProjection.match / scores', status: 'supported' },
      { concern: 'Game / match completion', source: 'GAME_COMPLETE / MATCH_COMPLETE events', status: 'supported' },
      { concern: 'Coin-flip breaker', source: 'applyCoinFlipBreaker → START_MATCH breakerSeat', status: 'supported' },
      { concern: 'Play-again prompts', source: 'UI local; requestPlayAgainNextGame command', status: 'supported' },
      { concern: 'Fault recovery / local restart', source: 'ackFault / requestLocalRestart', status: 'supported' },
      { concern: 'Admin / tip mute / skill tip', source: 'presentation/admin stores', status: 'presentation-local' }
    ],
    unsupportedOrDeferred: [
      {
        concern: 'Full tip mute / TipManager window globals wiring',
        note: 'Bridge emits plans; TipManager integration is harness/4F.3 host wiring'
      },
      {
        concern: 'Exact multi-splash sequencing timing from shipping splashChainMs',
        note: '4F.4: presentationGate.js matches foul=3000 / win=5000; AI setCanAct waits on bridge.canAiAct. Multi-step clinch splash chains still presentation-owned in host queuePlayAgain.'
      },
      {
        concern: 'Aim-assist pocket magnet feel',
        note: 'Remains presentation-local before intent.angle — verified as input path, not policy'
      }
    ],
    productionNote: 'Bridge productionWiring=isolated-until-4f3; SimplePoolGame unchanged'
  };
}
