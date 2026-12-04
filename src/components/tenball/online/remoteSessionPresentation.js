/**
 * Map play-pool-mp session.event envelopes onto the same presentation plans
 * offline SimplePoolGame uses (fouls, warnings, decisions, terminals).
 */
import { SESSION_EVENT_TYPES } from '../session/contracts.js';
import { mapEventToPresentation } from '../session/bridge/eventPresentation.js';
import { applyPresentationPlan } from '../session/host/applyPresentationPlan.js';

const SKIP_EVENT_TYPES = new Set([
  SESSION_EVENT_TYPES.PHYSICS_STEPPED,
  SESSION_EVENT_TYPES.COMMAND_ACCEPTED,
  SESSION_EVENT_TYPES.COMMAND_REJECTED,
  SESSION_EVENT_TYPES.SHOT_INTENT_RECORDED,
  SESSION_EVENT_TYPES.STATE_COMMITTED,
  SESSION_EVENT_TYPES.LIFECYCLE_CHANGED,
  SESSION_EVENT_TYPES.SHOT_BEGAN, // visual flight owned by shot.began WS
  SESSION_EVENT_TYPES.PHYSICAL_SHOT_COMPLETED
]);

/** Lean MP snapshot → shape mapEventToPresentation expects. */
export function leanToPresentationSnapshot(lean) {
  if (!lean) return null;
  return {
    ...lean,
    discipline: lean.discipline,
    rules: {
      shooter: lean.shooter ?? lean.rules?.shooter ?? null,
      phase: lean.phase ?? lean.rules?.phase ?? null,
      ballInHand: lean.ballInHand ?? lean.rules?.ballInHand ?? null,
      pushOut: { available: Boolean(lean.pushOutAvailable) },
      scores: lean.scores || lean.rules?.scores || null,
      ...(lean.rules && typeof lean.rules === 'object' ? lean.rules : {})
    },
    match: lean.match || null,
    pendingDecision: lean.pendingDecision || null
  };
}

export function shouldSkipSessionEventType(type) {
  return !type || SKIP_EVENT_TYPES.has(type);
}

/**
 * @returns {object[]} presentation plans (possibly empty)
 */
export function plansFromSessionEvent({ event, leanSnapshot, names = {} }) {
  const type = event?.type;
  if (shouldSkipSessionEventType(type)) return [];
  const mapped = mapEventToPresentation({
    event: {
      type,
      seq: event?.seq ?? 0,
      payload: event?.payload || {}
    },
    snapshot: leanToPresentationSnapshot(leanSnapshot),
    names
  });
  return mapped?.plans ? [...mapped.plans] : [];
}

export function applyRemotePresentationPlans(plans, host) {
  if (!host || !Array.isArray(plans) || !plans.length) return;
  for (const plan of plans) {
    try {
      applyPresentationPlan(plan, host);
    } catch {
      /* isolate */
    }
  }
}
