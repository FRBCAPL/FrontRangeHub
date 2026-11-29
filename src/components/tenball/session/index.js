/**
 * Play Pool game session — Phase 4A public surface.
 * Browser-independent. No React / networking / Supabase.
 */
export {
  SESSION_CONTRACT_VERSION,
  SESSION_LIFECYCLE,
  PLAY_UNIT,
  COMMAND_TYPES,
  SESSION_EVENT_TYPES,
  REJECT_REASONS,
  TEST_ONLY_INJECT_PHYSICAL,
  createCommandEnvelope,
  immutableClone
} from './contracts.js';

export { createGameSession } from './createGameSession.js';
export { validateCommandEnvelope, authorizeCommand } from './authorize.js';
export {
  validateShotIntent,
  describeShotPolicyBoundary,
  SHOT_POLICY_BOUNDARY_VERSION
} from './shotPolicyBoundary.js';
export {
  prepareSettlementProposal,
  describeSettleBoundary,
  SETTLE_BOUNDARY_VERSION
} from './settleBoundary.js';
export { attachTestHarness } from './testHarness.js';
export { createEventBus } from './events.js';
