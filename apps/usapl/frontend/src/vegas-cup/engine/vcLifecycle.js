import { deriveTournament, isMainLocked } from './vcDerive.js';
import { reconcileBracket } from './vcSeeding.js';

/**
 * Keeps the main-bracket placement in step with preliminary results until the
 * first main-bracket match starts. After that the bracket is never reseeded.
 */
export function syncBracket(state, ctx) {
  if (state.status !== 'running' || isMainLocked(state)) return [];
  const view = deriveTournament(state);
  if (!view.prelim.complete) return [];
  const { bracket, changed, note } = reconcileBracket(state.bracket, view.field, ctx.rng);
  if (!changed) return [];
  state.bracket = { ...bracket, generatedAt: ctx.now };
  return note ? [note] : [];
}
