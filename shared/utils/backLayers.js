/**
 * Browser Back closes in-app layers (modals, sub-screens) before leaving the page.
 *
 * Each open layer owns one same-URL history entry. Router state ({ usr, key, idx })
 * is copied onto that entry so React Router sees a no-op POP when it is removed.
 * A layer closed from the UI pops its own entry; entries left behind by layers that
 * closed out of order (or before a reload) are skipped automatically.
 */
const STATE_KEY = 'frphBack';
const LOAD_ID = Math.random().toString(36).slice(2, 10);

let seqCounter = 0;
let pendingBacks = 0;
let installed = false;
const stack = [];
const queued = [];

function entryMark() {
  const mark = typeof window !== 'undefined' ? window.history.state?.[STATE_KEY] : null;
  return mark && typeof mark === 'object' ? mark : null;
}

function pushEntry(layer) {
  const fresh = layer.seq === 0;
  seqCounter += 1;
  layer.seq = seqCounter;
  const state = { ...(window.history.state || {}), [STATE_KEY]: { load: LOAD_ID, seq: layer.seq } };
  const mark = entryMark();
  // Dev StrictMode runs a layer's effect twice. The first entry is already released
  // and still on top of history; replace it so Back does not fall through every modal.
  const orphanOnTop = fresh
    && mark
    && mark.load === LOAD_ID
    && !stack.some((item) => item.seq === mark.seq);
  if (orphanOnTop) window.history.replaceState(state, '', window.location.href);
  else window.history.pushState(state, '', window.location.href);
  stack.push(layer);
}

function goBack() {
  pendingBacks += 1;
  window.history.back();
}

function flushQueued() {
  while (queued.length) pushEntry(queued.shift());
}

function onPopState() {
  if (pendingBacks > 0) pendingBacks -= 1;
  const mark = entryMark();
  const here = mark && mark.load === LOAD_ID ? mark.seq : null;
  let keepIdx = here == null ? -1 : stack.findIndex((layer) => layer.seq === here);
  // A dead entry can sit above a modal that is still open. Close only the layers
  // that were above it, then step back onto the live one.
  const orphanAboveLive = keepIdx === -1 && here != null && stack.some((layer) => layer.seq < here);
  if (orphanAboveLive) {
    keepIdx = stack.reduce((count, layer) => count + (layer.seq < here ? 1 : 0), 0) - 1;
  }

  while (stack.length - 1 > keepIdx) {
    const top = stack[stack.length - 1];
    if (top.shouldIntercept?.()) {
      stack.pop();
      pushEntry(top);
      try { top.onBackRequest?.(); } catch { /* isolate */ }
      return;
    }
    stack.pop();
    top.closed = true;
    try { top.onBack?.(); } catch { /* isolate */ }
  }

  const landedOnLive = here != null && stack.some((layer) => layer.seq === here);
  if (mark && !landedOnLive && pendingBacks === 0 && (stack.length === 0 || orphanAboveLive)) {
    goBack();
    return;
  }
  if (pendingBacks === 0) flushQueued();
}

function install() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const mark = entryMark();
  if (mark && mark.load !== LOAD_ID) {
    const { [STATE_KEY]: _stale, ...rest } = window.history.state || {};
    window.history.replaceState(rest, '', window.location.href);
  }
  window.addEventListener('popstate', onPopState);
}

/**
 * @param {{ onBack?: () => void, shouldIntercept?: () => boolean, onBackRequest?: () => void }} handlers
 * @returns {object} layer handle for releaseBackLayer
 */
export function openBackLayer(handlers) {
  install();
  const layer = { ...handlers, seq: 0, closed: false };
  if (typeof window === 'undefined') return layer;
  if (pendingBacks > 0) queued.push(layer);
  else pushEntry(layer);
  return layer;
}

/** Call when the layer closes from the UI (or unmounts). */
export function releaseBackLayer(layer) {
  if (!layer || layer.closed) return;
  layer.closed = true;
  const q = queued.indexOf(layer);
  if (q !== -1) {
    queued.splice(q, 1);
    return;
  }
  const idx = stack.indexOf(layer);
  if (idx === -1) return;
  stack.splice(idx, 1);
  const { seq } = layer;
  // Deferred: a close that also navigates (onClose(); navigate('/x')) must keep the new page.
  window.setTimeout(() => {
    const mark = entryMark();
    if (mark && mark.load === LOAD_ID && mark.seq === seq) goBack();
  }, 0);
}
