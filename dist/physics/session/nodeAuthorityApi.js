/**
 * Node / play-pool-mp authority surface.
 *
 * Same GameSession engine as the browser path, but does NOT import host React
 * hooks (`useSessionEngineHost`). Render's play-pool-mp service has no `react`
 * package — importing `./index.js` would fail session load after coin flip.
 *
 * Keep exports aligned with what matchRuntime + commandProxy need.
 */
export {
  SESSION_CONTRACT_VERSION,
  SESSION_LIFECYCLE,
  PLAY_UNIT,
  COMMAND_TYPES,
  RETIRED_COMMAND_TYPES,
  SESSION_EVENT_TYPES,
  REJECT_REASONS,
  createCommandEnvelope,
  immutableClone
} from './contracts.js';

export { createGameSession } from './createGameSession.js';
export { validateCommandEnvelope, authorizeCommand } from './authorize.js';
export {
  validateShotIntent,
  resolveStrikeFromIntent,
  describeShotPolicyBoundary,
  SHOT_POLICY_BOUNDARY_VERSION,
  TEMPORARY_POLICY_PROFILE,
  SHIPPING_LOCAL_PROFILE,
  STRIKE_KIND,
  createShippingLocalPolicy
} from './shotPolicyBoundary.js';
export {
  legacyHandleShootStrikeReference,
  SHIPPING_LOCAL_POLICY_VERSION
} from './shippingLocalPolicy.js';
export {
  prepareSettlementProposal,
  describeSettleBoundary,
  SETTLE_BOUNDARY_VERSION
} from './settleBoundary.js';
export {
  prepareAtomicSettlement,
  buildShotEvalContext,
  SETTLE_SHOT_VERSION
} from './settleShot.js';
export {
  applyTablePlacement,
  TABLE_PLACEMENT_VERSION
} from './tablePlacement.js';
export {
  prepareDecisionSettlement,
  DECISION_SETTLEMENT_VERSION
} from './decisionSettlement.js';
export {
  normalizeMatchFormat,
  describeMatchFormat,
  evaluateMatchClinch,
  resolveNextBreakerSeat,
  MATCH_LIFECYCLE_VERSION
} from './matchLifecycle.js';
export { validateCuePlacement, CUE_PLACEMENT_VERSION } from './cuePlacementRules.js';
export { createEventBus } from './events.js';
export {
  createSessionRngBundle,
  freshMatchSeed,
  describeReproducibilityTuple,
  mulberry32,
  deriveStreamSeed,
  SESSION_RNG_VERSION,
  SESSION_RNG_ALGORITHM,
  STREAM_IDS
} from './rng/sessionRng.js';
export {
  reproducePhysicalShot,
  SHOT_EXECUTION_VERSION
} from './shotExecution.js';
