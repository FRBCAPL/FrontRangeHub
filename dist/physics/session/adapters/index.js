/**
 * Phase 4E adapters — isolated from production SimplePoolGame until Phase 4F.
 *
 * CRITICAL: Do not wire these into the live React settle path here.
 * Dual authoritative gameplay is forbidden.
 */
export {
  ADAPTER_CONTRACT_VERSION,
  createLocalPlaySession,
  makeCommand,
  trustedContext
} from './adapterCommon.js';

export { createHumanLocalAdapter } from './humanLocalAdapter.js';
export { createAiPlayerAdapter } from './aiPlayerAdapter.js';
export {
  describeShippingVsSessionShotPolicy,
  SHOT_POLICY_COMPARISON_VERSION
} from './shotPolicyComparison.js';
