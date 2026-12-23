/**
 * Phase 6 — persistence / restore / isolated replay (outside core authority I/O).
 */
export {
  SESSION_SNAPSHOT_VERSION,
  LOCAL_ACTIVE_MATCH_KEY,
  LOCAL_ACTIVE_MATCHES_KEY,
  LOCAL_REPLAY_MATCH_KEY,
  MAX_ACTIVE_SAVES_PER_DISCIPLINE,
  MAX_HISTORY_ENTRIES,
  STABLE_LIFECYCLES,
  isStableLifecycle
} from './snapshotVersion.js';

export {
  exportAuthorityCheckpoint,
  validateAuthorityCheckpoint,
  summarizeCheckpoint,
  isResumableActiveCheckpoint
} from './sessionSnapshot.js';

export {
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
  describeLocalPersistSupport
} from './localMatchStore.js';

export { createSessionFromCheckpoint } from './hydrateSession.js';
export { attachAutosave } from './attachAutosave.js';
export { pauseAndSaveMatch, pauseBlockedMessage } from './pauseMatch.js';
export {
  createIsolatedReplaySession,
  verifyCheckpointHistoryPhysically,
  previewRecordedStrikeOnReplaySession
} from './replaySession.js';

export { createShotReplayPlayer } from './shotReplayPlayer.js';
