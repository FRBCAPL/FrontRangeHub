/**
 * Play Pool game session — production public surface.
 * Browser-independent. No React / networking / Supabase.
 *
 * Test-only physical injection: import attachTestHarness from
 * `./testHarness.js` directly — never re-exported here.
 */
export {
  SESSION_CONTRACT_VERSION,
  SESSION_LIFECYCLE,
  PLAY_UNIT,
  COMMAND_TYPES,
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
  SHOT_POLICY_BOUNDARY_VERSION
} from './shotPolicyBoundary.js';
export {
  prepareSettlementProposal,
  describeSettleBoundary,
  SETTLE_BOUNDARY_VERSION
} from './settleBoundary.js';
export { createEventBus } from './events.js';