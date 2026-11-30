/**
 * Shared adapter helpers — Phase 4E.
 * Adapters never mutate authority except via session.dispatch + trusted context.
 */
import { createCommandEnvelope, COMMAND_TYPES } from '../contracts.js';
import { createGameSession } from '../createGameSession.js';

export const ADAPTER_CONTRACT_VERSION = '4f.1';

/**
 * Local-play session factory: explicitly opts into host restart.
 * createGameSession itself defaults allowHostRestart=false (restrictive).
 */
export function createLocalPlaySession(config = {}) {
  return createGameSession({
    ...config,
    recoveryPolicy: {
      allowHostRestart: true,
      ackGrantsRestart: false,
      ...(config.recoveryPolicy || {})
    }
  });
}

export function makeCommand(type, expectedStateVersion, payload = {}) {
  return createCommandEnvelope({
    commandId: `adp_${type}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    type,
    expectedStateVersion,
    payload
  });
}

export function trustedContext({ actorId, adapter, allowSystem = false }) {
  if (actorId == null || actorId === '') {
    throw new Error('trustedContext requires actorId from adapter — never from untrusted payload');
  }
  return {
    actorId,
    adapter: adapter || 'local',
    allowSystem: Boolean(allowSystem)
  };
}

export function seatForPlayerId(snapshot, playerId) {
  const p = (snapshot.players || []).find((pl) => String(pl.id) === String(playerId));
  return p ? Number(p.seat) : null;
}

export { COMMAND_TYPES };
