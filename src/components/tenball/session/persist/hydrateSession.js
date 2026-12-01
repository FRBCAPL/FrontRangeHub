/**
 * Phase 6 — create a GameSession from a validated authority checkpoint.
 */
import { createGameSession } from '../createGameSession.js';
import { SHIPPING_LOCAL_PROFILE } from '../shotPolicyBoundary.js';
import { validateAuthorityCheckpoint } from './sessionSnapshot.js';

/**
 * @param {object} checkpoint
 * @param {{ replayMode?: boolean, recoveryPolicy?: object }} [opts]
 */
export function createSessionFromCheckpoint(checkpoint, opts = {}) {
  const validated = validateAuthorityCheckpoint(checkpoint);
  if (!validated.ok) return validated;

  const a = validated.checkpoint.authority;
  const history = Array.isArray(validated.checkpoint.history)
    ? validated.checkpoint.history
    : [];

  const session = createGameSession({
    discipline: a.discipline,
    players: a.players,
    matchFormat: a.matchFormat,
    matchSeed: a.matchSeed,
    policyProfile: a.policyProfile || SHIPPING_LOCAL_PROFILE,
    recoveryPolicy: {
      allowHostRestart: true,
      ...(opts.recoveryPolicy || a.recoveryPolicy || {})
    },
    authorityRestore: {
      ...a,
      history
    },
    initialHistory: history,
    replayMode: opts.replayMode === true,
    suppressHistory: opts.replayMode === true
  });

  return {
    ok: true,
    session,
    presentation: validated.checkpoint.presentation || null,
    checkpoint: validated.checkpoint
  };
}
