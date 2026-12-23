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
 * Adapters (Phase 4E) — production Play Pool path is GameSession (4F.5 step 2).
 */
export {
  createLocalPlaySession,
  createHumanLocalAdapter,
  createAiPlayerAdapter,
  describeShippingVsSessionShotPolicy,
  ADAPTER_CONTRACT_VERSION
} from './adapters/index.js';

/**
 * Presentation bridge (Phase 4F.2) — mounted for all Play Pool matches (4F.5).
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

export {
  ENGINE_MODE_LEGACY,
  ENGINE_MODE_SESSION,
  latchEngineModeForNewMatch,
  isExperimentalSessionEngineEnabled,
  setExperimentalSessionEngineEnabled,
  describeExperimentalEngineControl,
  EXPERIMENTAL_ENGINE_VERSION
} from './experimentalEngine.js';

export {
  createSessionMatchRuntime,
  SESSION_MATCH_RUNTIME_VERSION
} from './host/index.js';

/**
 * Phase 5 — reproducibility / seeded RNG
 */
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

/**
 * Phase 6 — serialization / restore / isolated replay
 */
export {
  SESSION_SNAPSHOT_VERSION,
  MAX_HISTORY_ENTRIES,
  exportAuthorityCheckpoint,
  validateAuthorityCheckpoint,
  summarizeCheckpoint,
  isResumableActiveCheckpoint,
  createSessionFromCheckpoint,
  attachAutosave,
  pauseAndSaveMatch,
  pauseBlockedMessage,
  createIsolatedReplaySession,
  verifyCheckpointHistoryPhysically,
  previewRecordedStrikeOnReplaySession,
  createShotReplayPlayer,
  loadActiveMatchSave,
  listActiveMatchSummaries,
  listActiveMatchSummariesByDiscipline,
  peekActiveMatchSummary,
  countActiveSavesForDiscipline,
  saveActiveMatch,
  autosaveActiveMatch,
  clearActiveMatchSave,
  clearActiveMatchSaveForSession,
  checkpointIdentity,
  loadReplayMatchSave,
  peekReplayMatchSummary,
  saveReplayMatch,
  clearReplayMatchSave,
  describeLocalPersistSupport,
  MAX_ACTIVE_SAVES_PER_DISCIPLINE,
  isStableLifecycle
} from './persist/index.js';