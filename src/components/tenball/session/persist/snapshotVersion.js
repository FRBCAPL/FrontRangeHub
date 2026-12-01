/**
 * Phase 6 — versioned save / restore contracts.
 * Storage access stays outside GameSession authority.
 */

export const SESSION_SNAPSHOT_VERSION = '6.0';

/** localStorage keys (one active resumable match). */
export const LOCAL_ACTIVE_MATCH_KEY = 'playPool.activeMatch.v6';
export const LOCAL_REPLAY_MATCH_KEY = 'playPool.lastCompletedMatch.v6';

/** Bound history growth in browser storage. */
export const MAX_HISTORY_ENTRIES = 400;

export const STABLE_LIFECYCLES = Object.freeze([
  'rack_active',
  'intent_accepted',
  'awaiting_decision',
  'game_complete',
  'match_complete'
]);

export function isStableLifecycle(lifecycle) {
  return STABLE_LIFECYCLES.includes(lifecycle);
}
