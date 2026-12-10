/**
 * Phase 6 — build / validate authoritative checkpoints (no storage I/O).
 */
import { structuredCloneSafe } from '../../rules/contracts.js';
import { describeReproducibilityTuple, SESSION_RNG_VERSION } from '../rng/sessionRng.js';
import {
  SESSION_SNAPSHOT_VERSION,
  isStableLifecycle,
  MAX_HISTORY_ENTRIES
} from './snapshotVersion.js';

/**
 * @param {object} session — GameSession API
 * @param {{ history?: object[], presentation?: object }} [extra]
 */
export function exportAuthorityCheckpoint(session, extra = {}) {
  if (!session || typeof session.getSnapshot !== 'function') {
    return { ok: false, reason: 'invalid-session', errors: ['missing-session'] };
  }
  const snap = session.getSnapshot();
  if (!isStableLifecycle(snap.lifecycle)) {
    return {
      ok: false,
      reason: 'unstable-lifecycle',
      errors: [`lifecycle-${snap.lifecycle}`],
      lifecycle: snap.lifecycle
    };
  }
  const ids = typeof session._internal?.exportIdentitySets === 'function'
    ? session._internal.exportIdentitySets()
    : {
      settledShotIds: [],
      resolvedDecisionIds: [],
      completedGameIds: [],
      completedMatchIds: []
    };
  const matchFull = typeof session._internal?.exportMatchAuthority === 'function'
    ? session._internal.exportMatchAuthority()
    : snap.match;

  const history = Array.isArray(extra.history)
    ? extra.history.slice(-MAX_HISTORY_ENTRIES)
    : (typeof session.getAuthorityHistory === 'function'
      ? session.getAuthorityHistory().slice(-MAX_HISTORY_ENTRIES)
      : []);

  const checkpoint = {
    snapshotVersion: SESSION_SNAPSHOT_VERSION,
    savedAt: Date.now(),
    kind: 'authority-checkpoint',
    reproducibility: snap.reproducibility || describeReproducibilityTuple({
      matchSeed: snap.matchSeed,
      policyProfile: snap.policyProfile,
      discipline: snap.discipline
    }),
    authority: {
      sessionId: snap.sessionId,
      contractVersion: snap.contractVersion,
      lifecycle: snap.lifecycle,
      stateVersion: snap.stateVersion,
      discipline: snap.discipline,
      players: structuredCloneSafe(snap.players),
      matchFormat: structuredCloneSafe(snap.matchFormat),
      match: structuredCloneSafe(matchFull),
      recoveryPolicy: structuredCloneSafe(snap.recoveryPolicy),
      table: structuredCloneSafe(snap.table),
      rules: structuredCloneSafe(snap.rules),
      pendingShotIntent: structuredCloneSafe(snap.pendingShotIntent),
      policyProfile: snap.policyProfile,
      matchSeed: snap.matchSeed,
      rngVersion: snap.rngVersion || SESSION_RNG_VERSION,
      rngDrawCounts: snap.rngDrawCounts ? { ...snap.rngDrawCounts } : {},
      lastResolvedStrike: structuredCloneSafe(snap.lastResolvedStrike),
      lastPhysicalResult: structuredCloneSafe(snap.lastPhysicalResult),
      identitySets: {
        settledShotIds: [...(ids.settledShotIds || [])],
        resolvedDecisionIds: [...(ids.resolvedDecisionIds || [])],
        completedGameIds: [...(ids.completedGameIds || [])],
        completedMatchIds: [...(ids.completedMatchIds || [])]
      }
    },
    history,
    presentation: extra.presentation && typeof extra.presentation === 'object'
      ? structuredCloneSafe(extra.presentation)
      : null
  };

  const validated = validateAuthorityCheckpoint(checkpoint);
  if (!validated.ok) return validated;
  return { ok: true, checkpoint };
}

/**
 * @param {unknown} raw
 */
export function validateAuthorityCheckpoint(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object') {
    return { ok: false, reason: 'invalid-checkpoint', errors: ['not-an-object'] };
  }
  const cp = /** @type {Record<string, any>} */ (raw);
  if (cp.snapshotVersion !== SESSION_SNAPSHOT_VERSION) {
    errors.push(`snapshotVersion-${cp.snapshotVersion ?? 'missing'}`);
  }
  if (cp.kind !== 'authority-checkpoint') {
    errors.push('kind-mismatch');
  }
  const a = cp.authority;
  if (!a || typeof a !== 'object') {
    errors.push('missing-authority');
  } else {
    if (!a.discipline) errors.push('missing-discipline');
    if (!a.matchSeed) errors.push('missing-matchSeed');
    if (!a.lifecycle) errors.push('missing-lifecycle');
    if (!isStableLifecycle(a.lifecycle)) errors.push(`unstable-lifecycle-${a.lifecycle}`);
    if (!a.table || typeof a.table !== 'object') errors.push('missing-table');
    if (!a.rules || typeof a.rules !== 'object') errors.push('missing-rules');
    if (!a.match || typeof a.match !== 'object') errors.push('missing-match');
    if (!Array.isArray(a.players) || a.players.length < 1) errors.push('missing-players');
    if (!a.rngDrawCounts || typeof a.rngDrawCounts !== 'object') errors.push('missing-rngDrawCounts');
    if (!a.identitySets || typeof a.identitySets !== 'object') errors.push('missing-identitySets');
  }
  if (errors.length) {
    return {
      ok: false,
      reason: 'incompatible-or-corrupt-checkpoint',
      errors
    };
  }
  return { ok: true, checkpoint: cp };
}

/**
 * Active-slot resume policy:
 * mid-rack always; race/best-of between games; never match_complete or finished single.
 * @param {object|null|undefined} checkpoint
 */
export function isResumableActiveCheckpoint(checkpoint) {
  const a = checkpoint?.authority;
  if (!a) return false;
  if (a.match?.complete) return false;
  const life = a.lifecycle;
  if (life === 'match_complete') return false;
  const type = a.matchFormat?.type || 'single';
  // Single game finished = series over; play-again is a new match, not a resume.
  if (type === 'single' && (life === 'game_complete' || life === 'match_complete')) {
    return false;
  }
  return true;
}

/**
 * Compact summary for Resume Match UI (safe if corrupt).
 * @param {unknown} raw
 */
export function summarizeCheckpoint(raw) {
  const v = validateAuthorityCheckpoint(raw);
  if (!v.ok) {
    return { ok: false, reason: v.reason, errors: v.errors };
  }
  const a = v.checkpoint.authority;
  const p = v.checkpoint.presentation || {};
  const matchWins = a.match?.wins || { 1: 0, 2: 0 };
  const s = p.sessionScores;
  // Single-game sessions: show the running session tally saved by the host.
  const showSession = (a.matchFormat?.type || 'single') === 'single'
    && Number.isInteger(Number(s?.[1])) && Number(s?.[1]) >= 0
    && Number.isInteger(Number(s?.[2])) && Number(s?.[2]) >= 0;
  return {
    ok: true,
    discipline: a.discipline,
    lifecycle: a.lifecycle,
    matchFormat: a.matchFormat,
    wins: showSession ? { 1: Number(s[1]), 2: Number(s[2]) } : matchWins,
    players: a.players,
    playerNames: p.playerNames || null,
    vsComputer: p.vsComputer != null ? Boolean(p.vsComputer) : null,
    lessonOn: p.lessonOn != null ? Boolean(p.lessonOn) : null,
    savedAt: v.checkpoint.savedAt || null,
    matchSeed: a.matchSeed
  };
}
