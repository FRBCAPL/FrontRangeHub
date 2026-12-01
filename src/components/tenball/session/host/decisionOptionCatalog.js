/**
 * Phase 4F.4 — authoritative catalog of pending-decision kinds ↔ option ids
 * ↔ host presentation flags. Used by automated matrix tests and operators.
 *
 * Shipping restoration only — no new playing-rule options.
 */
import { DECISION_KINDS } from '../../rules/contracts.js';
import { FOOT_POCKETS } from '../../onePocketLogic.js';

export const DECISION_OPTION_CATALOG_VERSION = '7.0';

/**
 * @typedef {object} DecisionCatalogEntry
 * @property {string} kind
 * @property {string[]} disciplines  empty = all shipping disciplines that can raise it
 * @property {string[]} options
 * @property {string} hostFlag  key from mapPendingDecisionToHostFlags
 * @property {string} notes
 */

/** @type {readonly DecisionCatalogEntry[]} */
export const DECISION_OPTION_CATALOG = Object.freeze([
  Object.freeze({
    kind: DECISION_KINDS.CHOOSE_POCKET,
    disciplines: Object.freeze(['onepocket']),
    options: Object.freeze([...FOOT_POCKETS]),
    hostFlag: 'showPocketChoice',
    notes: 'Breaker chooses foot corner before break'
  }),
  Object.freeze({
    kind: DECISION_KINDS.PUSH_OUT_ACCEPT_RETURN,
    disciplines: Object.freeze(['nineball', 'tenball']),
    options: Object.freeze(['accept-table', 'return-shot']),
    hostFlag: 'showPushOutDecision',
    notes: 'Incoming after push-out stroke'
  }),
  Object.freeze({
    kind: DECISION_KINDS.ILLEGAL_POCKET_ACCEPT,
    disciplines: Object.freeze(['tenball', 'nineball']),
    options: Object.freeze(['accept-table', 'shooter-again']),
    hostFlag: 'showIllegalPocketOption',
    notes: 'Illegal called-shot / pocket accept'
  }),
  Object.freeze({
    kind: DECISION_KINDS.ILLEGAL_BREAK_RERACK,
    disciplines: Object.freeze(['eightball']),
    options: Object.freeze(['incoming-breaks', 'original-breaks']),
    hostFlag: 'showIllegalBreakOption',
    notes: 'CSI 2-3-3 illegal 8-ball break re-rack choice'
  }),
  Object.freeze({
    kind: DECISION_KINDS.OPENING_BREAK_VIOLATION,
    disciplines: Object.freeze(['straightpool']),
    options: Object.freeze(['accept-table', 'require-rerack']),
    hostFlag: 'showOpeningBreakViolation',
    notes: 'CSI 6-4 / 6-6: opponent accepts table or requires full re-rack + repeat opening break'
  }),
  Object.freeze({
    kind: DECISION_KINDS.DELIBERATE_FOUL_CHOICE,
    disciplines: Object.freeze(['straightpool']),
    options: Object.freeze(['accept-table', 'kitchen-bih', 'require-rerack']),
    hostFlag: 'showDeliberateFoulChoice',
    notes: 'CSI 6-17: opponent accepts table, takes kitchen BIH, or requires full re-rack'
  })
]);

export function catalogEntryForKind(kind) {
  return DECISION_OPTION_CATALOG.find((e) => e.kind === kind) || null;
}

export function allCatalogKinds() {
  return DECISION_OPTION_CATALOG.map((e) => e.kind);
}

/** Host flag keys that must be mutually exclusive for a given pending kind. */
export const HOST_DECISION_FLAG_KEYS = Object.freeze([
  'showPushOutDecision',
  'showIllegalPocketOption',
  'showIllegalBreakOption',
  'showPocketChoice',
  'showOpeningBreakViolation',
  'showDeliberateFoulChoice'
]);

/**
 * SimplePoolGame handler → session option id (must match resolveDecision payloads).
 * Labels on buttons may differ; option ids are authoritative.
 */
export const HOST_DECISION_ACTION_OPTIONS = Object.freeze({
  acceptPushOut: 'accept-table',
  declinePushOut: 'return-shot',
  acceptIllegalTable: 'accept-table',
  requireReshot: 'shooter-again',
  takeIllegalBreakMyself: 'incoming-breaks',
  forceOriginalBreakAgain: 'original-breaks',
  // Straight Pool
  acceptOpeningBreakTable: 'accept-table',
  requireOpeningBreakRerack: 'require-rerack',
  acceptDeliberateFoulTable: 'accept-table',
  deliberateFoulKitchenBIH: 'kitchen-bih',
  deliberateFoulRerack: 'require-rerack'
});
