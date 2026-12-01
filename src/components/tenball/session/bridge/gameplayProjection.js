/**
 * Phase 4F.2 — low-frequency gameplay UI projection (scores, decisions, match).
 * Built from getSnapshot() but selects presentation fields only.
 */
export const GAMEPLAY_PROJECTION_VERSION = '4f.2';

/**
 * @param {object} snapshot  immutable session snapshot
 */
export function createGameplayProjection(snapshot) {
  if (!snapshot) return null;
  const rules = snapshot.rules || {};
  const match = snapshot.match || {};
  const cue = snapshot.table?.cueBall || {};
  return Object.freeze({
    version: GAMEPLAY_PROJECTION_VERSION,
    sessionId: snapshot.sessionId,
    stateVersion: snapshot.stateVersion,
    lifecycle: snapshot.lifecycle,
    discipline: snapshot.discipline,
    players: Object.freeze((snapshot.players || []).map((p) => Object.freeze({ ...p }))),
    shooter: rules.shooter ?? null,
    phase: rules.phase ?? null,
    scores: rules.scores ? Object.freeze({ ...rules.scores }) : null,
    consecutiveFouls: rules.consecutiveFouls ?? null,
    pushOutAvailable: Boolean(rules.pushOut?.available),
    call: rules.call ? Object.freeze({ ...rules.call }) : null,
    eightGroups: rules.eight?.groups
      ? Object.freeze(structuredCloneSafe(rules.eight.groups))
      : null,
    onePocket: rules.onePocket
      ? Object.freeze(structuredCloneSafe(rules.onePocket))
      : null,
    straight: rules.straight
      ? Object.freeze(structuredCloneSafe(rules.straight))
      : null,
    pendingDecision: snapshot.pendingDecision
      ? Object.freeze(structuredCloneSafe(snapshot.pendingDecision))
      : null,
    ballInHand: Boolean(cue.ballInHand),
    cueRegion: cue.region || null,
    placementCommitted: Boolean(cue.placementCommitted),
    match: Object.freeze({
      matchId: match.matchId ?? null,
      gameId: match.gameId ?? null,
      wins: match.wins ? Object.freeze({ ...match.wins }) : null,
      complete: Boolean(match.complete),
      winner: match.winner ?? null,
      lastBreaker: match.lastBreaker ?? null
    }),
    matchFormat: snapshot.matchFormat
      ? Object.freeze({ ...snapshot.matchFormat })
      : null,
    settlementFault: snapshot.lastSettlementFault
      ? Object.freeze({ shotId: snapshot.lastSettlementFault.shotId })
      : null,
    simulationFault: snapshot.lastSimulationFault
      ? Object.freeze({ shotId: snapshot.lastSimulationFault.shotId })
      : null,
    recoveryPolicy: snapshot.recoveryPolicy
      ? Object.freeze({ ...snapshot.recoveryPolicy })
      : null
  });
}

function structuredCloneSafe(value) {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      /* fall through */
    }
  }
  return JSON.parse(JSON.stringify(value));
}
