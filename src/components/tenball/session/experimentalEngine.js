/**
 * Phase 4F.5 step 2 — GameSession is the sole gameplay engine.
 *
 * Legacy engine selection / rollback latch removed. Helpers kept so existing
 * imports and historical tests resolve to session-only behavior.
 */

export const EXPERIMENTAL_ENGINE_VERSION = '4f.5-step2';
export const ENGINE_MODE_LEGACY = 'legacy'; // historical constant; unused at runtime
export const ENGINE_MODE_SESSION = 'session';
export const PLAY_POOL_ADMIN_STORAGE_KEY = 'frph-play-pool-admin-settings';
export const PLAY_POOL_ADMIN_CHANGE_EVENT = 'playPoolAdminSettingsChange';

/**
 * Always true — GameSession is the only engine.
 * @returns {boolean}
 */
export function isExperimentalSessionEngineEnabled() {
  return true;
}

/**
 * No-op retained for API compatibility (toggle removed).
 * @param {boolean} _enabled
 */
export function setExperimentalSessionEngineEnabled(_enabled) {
  return null;
}

/**
 * Always latches session for a new match.
 * @returns {'session'}
 */
export function latchEngineModeForNewMatch() {
  return ENGINE_MODE_SESSION;
}

export function describeExperimentalEngineControl() {
  return {
    version: EXPERIMENTAL_ENGINE_VERSION,
    default: ENGINE_MODE_SESSION,
    storage: null,
    applyWhen: 'always',
    midMatchSwitch: false,
    legacyCodeRetained: false,
    soleEngine: ENGINE_MODE_SESSION,
    enablePath: 'GameSession is always on (legacy retired in 4F.5 step 2)',
    disablePath: null
  };
}
