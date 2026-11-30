/**
 * Phase 4F.3 — production host integration for experimental GameSession matches.
 */
export { createSessionMatchRuntime, SESSION_MATCH_RUNTIME_VERSION } from './createSessionMatchRuntime.js';
export { useSessionEngineHost } from './useSessionEngineHost.js';
export { applyPresentationPlan, APPLY_PRESENTATION_PLAN_VERSION } from './applyPresentationPlan.js';
export {
  buildHostViewPatch,
  mapPendingDecisionToHostFlags,
  SYNC_HOST_VIEW_VERSION
} from './syncHostViewFromSession.js';
export {
  blockLegacyAuthority,
  readLegacyAuthorityHits,
  resetLegacyAuthorityHits,
  SESSION_AUTHORITY_GUARDS_VERSION
} from './sessionAuthorityGuards.js';
// SessionEngineBadge.jsx is React-only — import directly from the .jsx file in the host UI.
