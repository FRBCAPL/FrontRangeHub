const STORAGE_KEY = 'playPoolPatternHelp';

/** Pattern help stays off until the player turns it on. */
export function readPatternHelpPref() {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writePatternHelpPref(on) {
  try {
    localStorage.setItem(STORAGE_KEY, on ? '1' : '0');
  } catch {
    /* ignore */
  }
}
