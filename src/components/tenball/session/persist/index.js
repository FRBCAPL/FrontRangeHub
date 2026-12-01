/**
 * Phase 6 — persistence / restore / isolated replay (outside core authority I/O).
 */
export {
  SESSION_SNAPSHOT_VERSION,
  LOCAL_ACTIVE_MATCH_KEY,
  LOCAL_REPLAY_MATCH_KEY,
  MAX_HISTORY_ENTRIES,
  STABLE_LIFECYCLES,
  isStableLifecycle
} from './snapshotVersion.js';

export {
  exportAuthorityCheckpoint,
  validateAuthorityCheckpoint,
  summarizeCheckpoint
} from './sessionSnapshot.js';

export {
  loadActiveMatchSave,
  peekActiveMatchSummary,
  saveActiveMatch,
  autosaveActiveMatch,
  clearActiveMatchSave,
  loadReplayMatchSave,
  peekReplayMatchSummary,
  saveReplayMatch,
  clearReplayMatchSave,
  describeLocalPersistSupport
} from './localMatchStore.js';

export { createSessionFromCheckpoint } from './hydrateSession.js';
export { attachAutosave } from './attachAutosave.js';
export {
  createIsolatedReplaySession,
  verifyCheckpointHistoryPhysically,
  previewRecordedStrikeOnReplaySession
} from './replaySession.js';

export { createShotReplayPlayer } from './shotReplayPlayer.js';
