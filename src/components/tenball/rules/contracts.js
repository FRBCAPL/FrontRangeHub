/**
 * Phase 3A — serializable rules contracts (JSDoc + factories).
 * Pure data only; no React / DOM / physics side effects.
 */

export const RULES_CONTRACT_VERSION = '3a.1';

/** @typedef {'nineball'|'tenball'|'eightball'|'onepocket'|'straightpool'|'straight'|'bank'} DisciplineId */
/** @typedef {'break'|'play'} RulesPhase */
/** @typedef {1|2} PlayerId */

export const DISCIPLINE_IDS = Object.freeze([
  'nineball',
  'tenball',
  'eightball',
  'onepocket',
  'straightpool',
  'straight',
  'bank'
]);

export const FOUL_CODES = Object.freeze({
  SCRATCH: 'scratch',
  WRONG_BALL_FIRST: 'wrong_ball_first',
  BREAK_WRONG_BALL_FIRST: 'break_wrong_ball_first',
  NO_CONTACT: 'no_contact',
  NO_RAIL_CONTACT: 'no_rail_contact',
  BREAK_CUSHION_FIRST: 'break_cushion_first',
  BREAK_INSUFFICIENT_CUSHIONS: 'break_insufficient_cushions',
  OPENING_BREAK_VIOLATION: 'opening_break_violation',
  DELIBERATE: 'deliberate_foul'
});

export const OUTCOME_TYPES = Object.freeze({
  PATCH_STATE: 'patch-state',
  SPOT_BALLS: 'spot-balls',
  BALL_IN_HAND: 'ball-in-hand',
  SWITCH_SHOOTER: 'switch-shooter',
  CONTINUE_SHOOTER: 'continue-shooter',
  PUSH_OUT_OFFER: 'push-out-offer',
  REQUEST_DECISION: 'request-decision',
  WARNING: 'warning',
  FOUL: 'foul',
  SCORE_DELTA: 'score-delta',
  OWE_DELTA: 'owe-delta',
  RACK_WIN: 'rack-win',
  GAME_LOSS: 'game-loss',
  RERACK: 'rerack',
  EVENT: 'event'
});

export const DECISION_KINDS = Object.freeze({
  ILLEGAL_POCKET_ACCEPT: 'illegal-pocket-accept',
  PUSH_OUT_ACCEPT_RETURN: 'push-out-accept-return',
  /** CSI 2-3-3: opponent chooses who breaks after illegal 8-ball break (not BIH). */
  ILLEGAL_BREAK_RERACK: 'illegal-break-rerack',
  CHOOSE_POCKET: 'choose-pocket',
  /** CSI 6-4 / 6-6: accept table or require full re-rack + repeat opening break. */
  OPENING_BREAK_VIOLATION: 'opening-break-violation',
  /** CSI 6-17 deliberate foul opponent options. */
  DELIBERATE_FOUL_CHOICE: 'deliberate-foul-choice',
  GENERIC: 'generic'
});

/**
 * Discipline family used by shared foul classification (not full discipline id).
 * @typedef {'rotation'|'eightball'|'onepocket'|'straightpool'} DisciplineFamily
 */

/**
 * @typedef {object} PocketedBallFact
 * @property {number|'cue'} id
 * @property {string|null} [pocketId]
 */

/**
 * Physical facts only — built by host/session from engine sensors.
 * @typedef {object} PhysicalShotResult
 * @property {string} physicsEngineVersion
 * @property {number} subSteps
 * @property {number} [frames]
 * @property {boolean} cueScratched
 * @property {PocketedBallFact[]} pocketed
 * @property {number|null} firstBallHitId
 * @property {boolean} contactMade
 * @property {boolean} railAfterContact
 * @property {number[]} objectCushionIds
 * @property {boolean} cueCushionBeforeContact
 * @property {boolean} [cueRailAfterContact]  cue cushion after first object contact (14.1 opening break)
 * @property {object[]} events
 * @property {object} table
 */

/**
 * Declared intent + pre-shot context (not physics).
 * @typedef {object} ShotContext
 * @property {boolean} isBreakShot
 * @property {boolean} isPushOutStroke
 * @property {DisciplineFamily} disciplineFamily
 * @property {number|null} [lowestIdAtStrokeStart]
 * @property {number[]|null} [legalObjectIdsAtStrokeStart]
 * @property {string|null} [shooterTargetPocket]
 * @property {{ ballId: number|null, pocketId: string|null }|null} [call]
 * @property {object} [playerDecision]
 */

/**
 * Explicit pending decision — first-class state, not a React dialog.
 * @typedef {object} PendingDecision
 * @property {string} kind
 * @property {PlayerId} toPlayer
 * @property {string[]} options
 * @property {object} [payload]
 * @property {string} [id]
 */

/**
 * @typedef {object} RulesState
 * @property {string} rulesetVersion
 * @property {string} contractVersion
 * @property {DisciplineId} disciplineId
 * @property {RulesPhase} phase
 * @property {PlayerId} shooter
 * @property {{1:number,2:number}} scores
 * @property {{1:number,2:number}} consecutiveFouls
 * @property {{1:boolean,2:boolean}} threeFoulWarned
 * @property {PendingDecision|null} pendingDecision
 * @property {number} stateVersion  monotonic; for stale decision rejection
 * @property {object} [call]
 * @property {object} [pushOut]
 * @property {object} [rotation]
 * @property {object} [eight]
 * @property {object} [onePocket]
 * @property {object} [straight]
 * @property {object} [bank]
 */

/**
 * @param {Partial<PhysicalShotResult>} [partial]
 * @returns {PhysicalShotResult}
 */
export function createPhysicalShotResult(partial = {}) {
  return {
    physicsEngineVersion: partial.physicsEngineVersion ?? 'unknown',
    subSteps: partial.subSteps ?? 16,
    frames: partial.frames ?? 0,
    cueScratched: Boolean(partial.cueScratched),
    pocketed: Array.isArray(partial.pocketed) ? partial.pocketed.map((p) => ({ ...p })) : [],
    firstBallHitId: partial.firstBallHitId ?? null,
    contactMade: Boolean(partial.contactMade),
    railAfterContact: Boolean(partial.railAfterContact),
    objectCushionIds: Array.isArray(partial.objectCushionIds)
      ? [...partial.objectCushionIds]
      : [],
    cueCushionBeforeContact: Boolean(partial.cueCushionBeforeContact),
    cueRailAfterContact: Boolean(partial.cueRailAfterContact),
    events: Array.isArray(partial.events) ? partial.events.map((e) => ({ ...e })) : [],
    table: partial.table && typeof partial.table === 'object'
      ? structuredCloneSafe(partial.table)
      : { balls: [], cueBall: null }
  };
}

/**
 * @param {DisciplineId} disciplineId
 * @param {Partial<RulesState>} [partial]
 * @returns {RulesState}
 */
export function createInitialRulesState(disciplineId, partial = {}) {
  /** @type {import('./contracts.js').RulesState} */
  const state = {
    rulesetVersion: partial.rulesetVersion ?? 'behavior-shipping',
    contractVersion: RULES_CONTRACT_VERSION,
    disciplineId,
    phase: partial.phase ?? 'break',
    shooter: partial.shooter ?? 1,
    scores: { 1: 0, 2: 0, ...(partial.scores || {}) },
    consecutiveFouls: { 1: 0, 2: 0, ...(partial.consecutiveFouls || {}) },
    threeFoulWarned: { 1: false, 2: false, ...(partial.threeFoulWarned || {}) },
    pendingDecision: partial.pendingDecision ?? null,
    stateVersion: partial.stateVersion ?? 0,
    call: partial.call ?? { ballId: null, pocketId: null },
    pushOut: {
      available: false,
      pending: false,
      usedThisStroke: false,
      ...(partial.pushOut || {})
    }
  };
  // Optional discipline bags omitted when unused (JSON-stable / serializable).
  if (partial.rotation !== undefined) state.rotation = partial.rotation;
  if (partial.eight !== undefined) state.eight = partial.eight;
  if (partial.onePocket !== undefined) state.onePocket = partial.onePocket;
  if (partial.straight !== undefined) state.straight = partial.straight;
  if (partial.bank !== undefined) state.bank = partial.bank;
  return state;
}

/**
 * structuredClone with JSON fallback for plain serializable values.
 * @param {unknown} value
 */
export function structuredCloneSafe(value) {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      /* fall through */
    }
  }
  return JSON.parse(JSON.stringify(value));
}
