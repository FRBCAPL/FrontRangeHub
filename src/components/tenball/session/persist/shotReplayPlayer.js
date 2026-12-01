/**
 * Phase 6 close-out — sequential shot replay from recorded history.
 * Isolated session only; never touches a live match.
 */
import { createIsolatedReplaySession, previewRecordedStrikeOnReplaySession } from './replaySession.js';
import { validateAuthorityCheckpoint } from './sessionSnapshot.js';
import { structuredCloneSafe } from '../../rules/contracts.js';

/**
 * Build a simple Next/Prev/Play controller over recorded shot-began entries.
 * @param {object} checkpoint
 * @param {{ session?: object }} [opts] reuse an existing isolated replay session when provided
 */
export function createShotReplayPlayer(checkpoint, opts = {}) {
  const validated = validateAuthorityCheckpoint(checkpoint);
  if (!validated.ok) return validated;

  const history = Array.isArray(validated.checkpoint.history)
    ? validated.checkpoint.history
    : [];
  /** @type {{ began: object, settle: object|null }[]} */
  const shots = [];
  for (let i = 0; i < history.length; i += 1) {
    const entry = history[i];
    if (entry?.type !== 'shot-began' || !entry.resolvedStrike?.strike) continue;
    if (!entry.resolvedStrike.tableBefore) continue;
    const settle = history.slice(i + 1).find((e) => (
      e?.type === 'settlement-committed' && e.shotId === entry.shotId
    )) || null;
    shots.push({ began: entry, settle });
  }

  if (!shots.length) {
    return {
      ok: false,
      reason: 'no-recorded-shots',
      errors: ['history-empty-or-incomplete']
    };
  }

  let session = opts.session || null;
  let presentation = null;
  if (session) {
    if (typeof session.isReplaySession !== 'function' || !session.isReplaySession()) {
      return { ok: false, reason: 'not-replay-session', errors: ['session-not-isolated'] };
    }
  } else {
    const hydrated = createIsolatedReplaySession(validated.checkpoint);
    if (!hydrated.ok) return hydrated;
    session = hydrated.session;
    presentation = hydrated.presentation;
  }

  let index = 0;
  /** @type {'pre'|'post'} */
  let phase = 'pre';

  function status() {
    const cur = shots[index];
    return {
      ok: true,
      index,
      total: shots.length,
      phase,
      shotId: cur?.began?.shotId ?? null,
      wins: cur?.settle?.wins ? structuredCloneSafe(cur.settle.wins) : null,
      shooter: cur?.settle?.shooter ?? null,
      lifecycle: cur?.settle?.lifecycle ?? null,
      hasPrev: index > 0,
      hasNext: index < shots.length - 1,
      canPlay: phase === 'pre'
    };
  }

  function showPreShot() {
    const cur = shots[index];
    const table = cur.began.resolvedStrike.tableBefore;
    const patched = session._internal.replaceTableForReplay(table);
    if (!patched.ok) return patched;
    phase = 'pre';
    return { ok: true, ...status(), table };
  }

  function playCurrentShot() {
    const cur = shots[index];
    if (phase !== 'pre') {
      // Re-show pre then play so Play is idempotent after Next.
      const pre = showPreShot();
      if (!pre.ok) return pre;
    }
    const played = previewRecordedStrikeOnReplaySession(
      session,
      cur.began.resolvedStrike
    );
    if (!played.ok) return played;
    phase = 'post';
    return {
      ok: true,
      ...status(),
      tableHashAfter: played.tableHashAfter,
      recordedSettlementHash: cur.settle?.tableHash ?? null,
      settlementMatches: cur.settle?.tableHash
        ? cur.settle.tableHash === played.tableHashAfter
        : null
    };
  }

  function next() {
    if (index >= shots.length - 1) return { ok: false, reason: 'at-end', ...status() };
    index += 1;
    return showPreShot();
  }

  function prev() {
    if (index <= 0) return { ok: false, reason: 'at-start', ...status() };
    index -= 1;
    return showPreShot();
  }

  function seek(i) {
    const n = Math.floor(Number(i));
    if (!Number.isFinite(n) || n < 0 || n >= shots.length) {
      return { ok: false, reason: 'out-of-range', ...status() };
    }
    index = n;
    return showPreShot();
  }

  // Start at first recorded pre-shot (not final completed table).
  showPreShot();

  return {
    ok: true,
    session,
    presentation,
    checkpoint: validated.checkpoint,
    shotCount: shots.length,
    status,
    showPreShot,
    playCurrentShot,
    next,
    prev,
    seek,
    dispose: () => { /* session is disposable; no timers */ }
  };
}
