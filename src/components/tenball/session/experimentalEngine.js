/**
 * Phase 4F.5 — GameSession engine selection (production default).
 *
 * Default ON (session). Legacy remains available as temporary rollback via admin.
 * Selection is read when a match is initialized and must stay fixed for that match
 * (no mid-match switching).
 *
 * Reads/writes the same localStorage blob as playPoolAdminStore, but does not
 * import that module (keeps Node session tests free of Vite-only path resolution).
 */

export const EXPERIMENTAL_ENGINE_VERSION = '4f.5';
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

/**
 * Whether the *next* new match should use GameSession.
 * 4F.5: default ON unless explicitly set false (legacy rollback).
 * @returns {boolean}
 */
export function isExperimentalSessionEngineEnabled(settings) {
  const src = settings != null ? settings : readRawSettings();
  if (src == null || typeof src !== 'object') return true;
  if (!Object.prototype.hasOwnProperty.call(src, 'experimentalSessionEngine')) return true;
  return src.experimentalSessionEngine !== false;
}

/**
 * Persist admin preference. Does not affect an already-running match.
 * Merges into the existing admin settings blob.
 * @param {boolean} enabled  true = session (default); false = legacy rollback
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
    default: ENGINE_MODE_SESSION,
    storage: `${PLAY_POOL_ADMIN_STORAGE_KEY}.experimentalSessionEngine`,
    applyWhen: 'new-match-only',
    midMatchSwitch: false,
    legacyCodeRetained: true,
    enablePath: 'Play Pool Admin → Settings → Session engine (default on)',
    disablePath: 'Uncheck session engine (legacy rollback), then start a new match'
  };
}
