/**
 * Play Pool rules package — Phase 3A public surface.
 * Independent of React, Canvas, DOM, Supabase, audio, coaching.
 */

export {
  RULES_CONTRACT_VERSION,
  DISCIPLINE_IDS,
  FOUL_CODES,
  OUTCOME_TYPES,
  DECISION_KINDS,
  createPhysicalShotResult,
  createInitialRulesState,
  structuredCloneSafe
} from './contracts.js';

export {
  patchState,
  spotBalls,
  ballInHand,
  switchShooter,
  continueShooter,
  pushOutOffer,
  requestDecision,
  requestPushOutDecision,
  requestIllegalPocketDecision,
  warning,
  foul,
  scoreDelta,
  oweDelta,
  rackWin,
  gameLoss,
  rerack,
  rulesEvent
} from './outcome.js';

export {
  OUTCOME_PRECEDENCE,
  sortOutcomes,
  resolveOutcomeConflicts,
  batchRequiresDecision
} from './ordering.js';

export { applyOutcomes, clearPendingDecision } from './applyOutcomes.js';

export {
  assertSerializable,
  roundTripJson,
  deepFreezeClone,
  deepFreeze
} from './serialize.js';

export {
  classifyFoul,
  classifyPushOutFoul,
  foulInputFromPhysical
} from './common/fouls.js';

export {
  evaluateThreeFoulProgress,
  clearConsecutiveFoulsForPlayer
} from './common/threeFoul.js';

export {
  isPushOutAvailableAfterBreak,
  isPushOutAvailableAfterBreakFoul,
  isBreakRelatedFoul
} from './common/pushOut.js';

export {
  planApplyOutcomes,
  planApplyDecision,
  snapshotRulesState
} from './host/applyOutcomesAdapter.js';
