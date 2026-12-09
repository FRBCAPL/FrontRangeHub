import { writeLocal } from './vegasCupLocal.js';

const RETRY_DELAYS = [1000, 2000, 4000, 8000, 15000];

/**
 * Saves the latest tournament state with revision protection. Only one save
 * is in flight at a time; changes made meanwhile are saved right after.
 * Unsaved changes live in local storage until the server confirms them.
 */
export function createSyncController({
  store, storage, eventId, revision, state, onChange = () => {}, onSaved = () => {},
  setTimer = setTimeout, clearTimer = clearTimeout, now = () => new Date().toISOString(),
}) {
  const s = {
    revision,
    state,
    dirty: false,
    saving: false,
    stale: false,
    offline: false,
    error: '',
    lastSavedAt: null,
    unsavedCount: 0,
  };
  let retryIndex = 0;
  let timer = null;
  let disposed = false;

  const snapshot = () => ({ ...s });
  const emit = () => { if (!disposed) onChange(snapshot()); };
  const persistLocal = () => writeLocal(storage, eventId, { baseRevision: s.revision, state: s.state, dirty: s.dirty });

  function scheduleRetry() {
    if (timer || disposed) return;
    const delay = RETRY_DELAYS[Math.min(retryIndex, RETRY_DELAYS.length - 1)];
    retryIndex += 1;
    timer = setTimer(() => { timer = null; flush(); }, delay);
  }

  async function flush() {
    if (disposed || s.saving || !s.dirty || s.stale) return;
    s.saving = true;
    emit();
    const sent = s.state;
    const res = await store.saveEvent(eventId, s.revision, sent);
    s.saving = false;
    if (disposed) return;
    if (res.ok) {
      s.revision = res.revision;
      s.lastSavedAt = now();
      s.offline = false;
      s.error = '';
      retryIndex = 0;
      if (s.state === sent) {
        s.dirty = false;
        s.unsavedCount = 0;
      }
      persistLocal();
      emit();
      try { onSaved(s.revision); } catch { /* a failed notice must never affect saving */ }
      if (s.dirty) flush();
      return;
    }
    if (res.stale) {
      s.stale = true;
      emit();
      return;
    }
    s.offline = Boolean(res.offline);
    s.error = res.error || 'Save failed.';
    emit();
    scheduleRetry();
  }

  return {
    get: snapshot,
    /** Records a new confirmed state locally and saves it. Returns false when stale. */
    apply(next) {
      if (s.stale || disposed) return false;
      s.state = next;
      s.dirty = true;
      s.unsavedCount += 1;
      persistLocal();
      emit();
      flush();
      return true;
    },
    retryNow() {
      if (timer) { clearTimer(timer); timer = null; }
      return flush();
    },
    flush,
    dispose() {
      disposed = true;
      if (timer) clearTimer(timer);
    },
  };
}
