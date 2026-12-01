/**
 * Phase 4D — match format + game/match identity helpers.
 * Reuses shipping matchFormat.js; does not encode discipline playing rules.
 */
import {
  DEFAULT_MATCH,
  gamesNeeded,
  leadingWinner,
  nextBreaker,
  matchLabel
} from '../matchFormat.js';
import { structuredCloneSafe } from './contracts.js';

export const MATCH_LIFECYCLE_VERSION = '4d.1';

/**
 * Normalize session match configuration (separate from discipline rules).
 * @param {object} [raw]
 */
export function normalizeMatchFormat(raw = null) {
  const base = { ...DEFAULT_MATCH, ...(raw || {}) };
  const type = ['single', 'race', 'bestof'].includes(base.type) ? base.type : 'single';
  let length = Number(base.length) || 1;
  if (type === 'single') length = 1;
  if (type === 'bestof' && length % 2 === 0) length += 1;
  length = Math.max(1, Math.min(99, length));
  const breakRule = ['winner', 'alternate', 'loser'].includes(base.breakRule)
    ? base.breakRule
    : 'alternate';
  const result = { type, length, breakRule };
  // Straight Pool: preserve pointsToWin if provided.
  if (base.pointsToWin != null) {
    const pts = Number(base.pointsToWin);
    if (Number.isInteger(pts) && pts >= 1 && pts <= 10000) {
      result.pointsToWin = pts;
    }
  }
  return result;
}

export function describeMatchFormat(format) {
  const f = normalizeMatchFormat(format);
  return {
    ...f,
    gamesNeeded: gamesNeeded(f),
    label: matchLabel(f),
    matchLifecycleVersion: MATCH_LIFECYCLE_VERSION
  };
}

export function createMatchIdentity(sessionId, seq = 1) {
  return `${sessionId}_match_${seq}`;
}

export function createGameIdentity(matchId, gameIndex) {
  return `${matchId}_game_${gameIndex}`;
}

/**
 * @param {object} scores {1,2}
 * @param {object} format
 * @returns {1|2|null}
 */
export function evaluateMatchClinch(scores, format) {
  return leadingWinner(scores, normalizeMatchFormat(format));
}

/**
 * Subsequent-game breaker using shipping nextBreaker.
 */
export function resolveNextBreakerSeat({
  breakRule,
  lastBreaker,
  winner
}) {
  return nextBreaker({
    breakRule: breakRule || 'alternate',
    lastBreaker: lastBreaker ?? 1,
    winner
  });
}

/**
 * Build initial match authority block.
 */
export function createMatchState({
  sessionId,
  matchSeq = 1,
  format = null,
  breakerSeat = 1
}) {
  const matchId = createMatchIdentity(sessionId, matchSeq);
  const matchFormat = normalizeMatchFormat(format);
  return {
    matchId,
    matchSeq,
    matchFormat,
    gameIndex: 0,
    gameId: null,
    rackIndex: 0,
    wins: { 1: 0, 2: 0 },
    complete: false,
    winner: null,
    lastBreaker: breakerSeat,
    lastWinner: null,
    lastCompletedGameId: null
  };
}

export function snapshotMatchPublic(match) {
  return structuredCloneSafe({
    matchId: match.matchId,
    gameIndex: match.gameIndex,
    gameId: match.gameId,
    rackIndex: match.rackIndex,
    wins: match.wins,
    complete: match.complete,
    winner: match.winner,
    lastBreaker: match.lastBreaker,
    lastWinner: match.lastWinner,
    lastCompletedGameId: match.lastCompletedGameId
  });
}

export { gamesNeeded, leadingWinner, nextBreaker, matchLabel, DEFAULT_MATCH };
