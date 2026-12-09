import { VcCommandError } from './vcErrors.js';
import { cryptoRandom } from './vcRandom.js';
import { syncBracket } from './vcLifecycle.js';
import { drawPrelims, setTeams, startTournament } from './vcCommandsSetup.js';
import {
  clearResult, correctResult, recordResult, resolvePlacement, startMatch, unstartMatch, withdrawTeam,
} from './vcCommandsPlay.js';

export { deriveTournament } from './vcDerive.js';
export { createEventState, validateEventShape } from './vcState.js';

const HANDLERS = {
  setTeams,
  drawPrelims,
  startTournament,
  startMatch,
  unstartMatch,
  recordResult,
  correctResult,
  clearResult,
  withdrawTeam,
  resolvePlacement,
};

const MAX_APPLIED_OPS = 2000;

export const VC_COMMAND_TYPES = Object.keys(HANDLERS);

/**
 * Applies one director action. Never mutates `state`.
 * Returns { ok, state, duplicate?, text?, notes?, error?, flagged?, matchIds? }.
 * Re-sending an already applied opId is a harmless no-op.
 */
export function applyCommand(state, command, options = {}) {
  const { opId, type, payload = {} } = command || {};
  if (!opId) return { ok: false, error: 'Command is missing an operation id.' };
  if (state.appliedOps.includes(opId)) return { ok: true, duplicate: true, state };
  const handler = HANDLERS[type];
  if (!handler) return { ok: false, error: `Unknown action "${type}".` };
  const ctx = {
    now: options.now || new Date().toISOString(),
    rng: options.rng || cryptoRandom,
    actor: options.actor || null,
  };
  try {
    const draft = structuredClone(state);
    const res = handler(draft, payload, ctx);
    const next = res.state;
    const notes = [...(res.notes || []), ...syncBracket(next, ctx)];
    next.seq += 1;
    next.history = [
      ...next.history,
      {
        seq: next.seq,
        at: ctx.now,
        type,
        text: res.text,
        notes,
        opId,
        actor: ctx.actor,
        ...(res.data ? { data: res.data } : {}),
      },
    ];
    next.appliedOps = [...next.appliedOps, opId].slice(-MAX_APPLIED_OPS);
    return { ok: true, state: next, text: res.text, notes };
  } catch (err) {
    if (err instanceof VcCommandError) {
      return { ok: false, error: err.message, flagged: err.flagged, matchIds: err.matchIds };
    }
    throw err;
  }
}
