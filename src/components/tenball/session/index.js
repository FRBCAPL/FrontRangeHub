/**
 * Play Pool game session — production public surface (Phase 4A–4D).
 * Browser-independent. No React / networking / Supabase.
 *
 * Test-only physical injection: import attachTestHarness from
 * `./testHarness.js` directly — never re-exported here.
 *
 * Physics scheduling: session.stepPhysicsFrame / session.runPhysicsUntilRest
 * (not player command envelopes; not for untrusted network clients).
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

/**
 * Isolated adapters (Phase 4E). Do NOT wire into production SimplePoolGame until 4F.3.
 * Import from `./adapters/index.js` for explicit isolation boundary.
 */
export {
  createLocalPlaySession,
  createHumanLocalAdapter,
  createAiPlayerAdapter,
  describeShippingVsSessionShotPolicy,
  ADAPTER_CONTRACT_VERSION
} from './adapters/index.js';

/**
 * Isolated presentation bridge (Phase 4F.2). Do NOT wire into SimplePoolGame until 4F.3.
 */
export {
  createPresentationBridge,
  createRenderProjection,
  createGameplayProjection,
  mapEventToPresentation,
  previewCuePlacement,
  createAnimationScheduler,
  describePresentationInventory,
  PRESENTATION_BRIDGE_VERSION
} from './bridge/index.js';