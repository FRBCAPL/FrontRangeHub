/**
 * Phase 6 — isolated replay. Never mutates a live match session.
 */
import { reproducePhysicalShot } from '../shotExecution.js';
import { hashTableState } from '../../engine/poolPhysics.js';
import { createSessionFromCheckpoint } from './hydrateSession.js';
import { validateAuthorityCheckpoint } from './sessionSnapshot.js';

/**
 * Create a disposable replay GameSession from a checkpoint.
 * Autosave / live AI must not be attached by the caller.
 */
export function createIsolatedReplaySession(checkpoint) {
  return createSessionFromCheckpoint(checkpoint, { replayMode: true });
}

/**
 * Verify recorded shot-began entries reproduce physically (and optional settlement hashes).
 * Does not touch any live session.
 * @param {object} checkpoint
 */
export function verifyCheckpointHistoryPhysically(checkpoint) {
  const validated = validateAuthorityCheckpoint(checkpoint);
  if (!validated.ok) return validated;
  const history = validated.checkpoint.history || [];
  const results = [];
  for (let i = 0; i < history.length; i += 1) {
    const entry = history[i];
    if (entry?.type !== 'shot-began' || !entry.resolvedStrike?.strike) continue;
    const recorded = entry.resolvedStrike;
    const table = recorded.tableBefore;
    if (!table) {
      results.push({ index: i, ok: false, reason: 'missing-tableBefore' });
      continue;
    }
    const repro = reproducePhysicalShot({
      table,
      strike: recorded.strike
    });
    if (!repro.ok) {
      results.push({ index: i, ok: false, reason: 'reproduce-failed', errors: repro.errors });
      continue;
    }
    const settle = history.slice(i + 1).find((e) => (
      e?.type === 'settlement-committed' && e.shotId === entry.shotId
    ));
    const matchHash = settle?.tableHash
      ? settle.tableHash === repro.tableHashAfter
      : true;
    results.push({
      index: i,
      ok: matchHash,
      shotId: entry.shotId,
      tableHashAfter: repro.tableHashAfter,
      recordedSettlementHash: settle?.tableHash ?? null
    });
  }
  return {
    ok: results.every((r) => r.ok),
    results,
    checked: results.length
  };
}

/**
 * Apply one recorded resolved strike onto an isolated replay session's table
 * for presentation (read-only path). Does not settle rules or award wins.
 */
export function previewRecordedStrikeOnReplaySession(session, resolvedStrike) {
  if (!session?.isReplaySession?.()) {
    return { ok: false, reason: 'not-replay-session' };
  }
  if (!resolvedStrike?.strike || !resolvedStrike?.tableBefore) {
    return { ok: false, reason: 'missing-recorded-strike' };
  }
  const repro = reproducePhysicalShot({
    table: resolvedStrike.tableBefore,
    strike: resolvedStrike.strike
  });
  if (!repro.ok) return repro;
  const nextTable = repro.nextTable || {
    ...resolvedStrike.tableBefore,
    cueBall: repro.physical?.table?.cueBall,
    balls: repro.physical?.table?.balls
  };
  if (typeof session._internal?.replaceTableForReplay === 'function' && nextTable) {
    const patched = session._internal.replaceTableForReplay(nextTable);
    if (!patched.ok) return patched;
  }
  return {
    ok: true,
    tableHashAfter: repro.tableHashAfter
      || hashTableState(nextTable.cueBall, nextTable.balls),
    nextTable
  };
}
