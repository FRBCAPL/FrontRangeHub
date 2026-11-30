/**
 * Phase 4F.3 — experimental GameSession engine selection.
 *
 * Default OFF. Selection is read when a match is initialized and must stay
 * fixed for that match (no mid-match switching).
 *
 * Reads/writes the same localStorage blob as playPoolAdminStore, but does not
 * import that module (keeps Node session tests free of Vite-only path resolution).
 */

export const EXPERIMENTAL_ENGINE_VERSION = '4f.3';
export const ENGINE_MODE_LEGACY = 'legacy';
export const ENGINE_MODE_SESSION = 'session';
export const PLAY_POOL_ADMIN_STORAGE_KEY = 'frph-play-pool-admin-settings';
export const PLAY_POOL_ADMIN_CHANGE_EVENT = 'playPoolAdminSettingsChange';

function readRawSettings() {
  if (typeof localStorage === 'undefined') return {};
  try {
    return JSON.parse(localStorage.getItem(PLAY_POOL_ADMIN_STORAGE_KEY) || 'null') || {};
  } catch {
    return {};
  }
}

function writeRawSettings(next) {
  if (typeof localStorage === 'undefined') return next;
  localStorage.setItem(PLAY_POOL_ADMIN_STORAGE_KEY, JSON.stringify(next));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PLAY_POOL_ADMIN_CHANGE_EVENT, { detail: next }));
  }
  return next;
}

/** @returns {boolean} admin preference for the *next* new match (default false) */
export function isExperimentalSessionEngineEnabled(settings) {
  const src = settings != null ? settings : readRawSettings();
  return src?.experimentalSessionEngine === true;
}

/**
 * Persist admin preference. Does not affect an already-running match.
 * Merges into the existing admin settings blob.
 * @param {boolean} enabled
 */
export function setExperimentalSessionEngineEnabled(enabled) {
  const current = readRawSettings();
  return writeRawSettings({
    ...current,
    experimentalSessionEngine: Boolean(enabled)
  });
}

/**
 * Snapshot engine mode at match start. Pass the result into the table mount;
 * ignore later admin toggles until the next match remount.
 * @returns {'legacy'|'session'}
 */
export function latchEngineModeForNewMatch(settings) {
  return isExperimentalSessionEngineEnabled(settings)
    ? ENGINE_MODE_SESSION
    : ENGINE_MODE_LEGACY;
}

export function describeExperimentalEngineControl() {
  return {
    version: EXPERIMENTAL_ENGINE_VERSION,
    default: ENGINE_MODE_LEGACY,
    storage: `${PLAY_POOL_ADMIN_STORAGE_KEY}.experimentalSessionEngine`,
    applyWhen: 'new-match-only',
    midMatchSwitch: false,
    enablePath: 'Play Pool Admin → Settings → Experimental session engine',
    disablePath: 'Uncheck the same control, then start a new match (Game menu → Reset match)'
  };
}
