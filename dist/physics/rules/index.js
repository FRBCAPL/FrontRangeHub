/**
 * Play Pool rules package — Phase 3A/3B public surface.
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
  clearPushOutOffer,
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
  rulesEvent,
  setConsecutiveFouls,
  setThreeFoulWarned
} from './outcome.js';

export {
  OUTCOME_PRECEDENCE,
  sortOutcomes,
  resolveOutcomeConflicts,
  batchRequiresDecision,
  OutcomeBatchError
} from './ordering.js';

export {
  applyOutcomes,
  tryApplyOutcomes,
  clearPendingDecision
} from './applyOutcomes.js';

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
  detectIllegalCallPocketIds,
  calledShotMade
} from './common/callShot.js';

export {
  evaluateRotationShot,
  applyRotationDecision,
  isLegalMoneyWin
} from './common/rotation.js';

export {
  PATCH_STATE_ALLOWED_KEYS,
  PATCH_STATE_FORBIDDEN_KEYS,
  validateOutcomeBatch,
  checkRulesStateInvariants
} from './invariants.js';

export {
  createDecisionId,
  authorizePlayerDecision,
  resetDecisionSeqForTests
} from './decisions.js';

export {
  planApplyOutcomes,
  planApplyDecision,
  planAuthorizedDecision,
  snapshotRulesState
} from './host/applyOutcomesAdapter.js';

export {
  commitRotationPlan,
  buildRotationEvalInput
} from './host/rotationCommit.js';

export { getDisciplineRules, listDisciplineRules } from './registry.js';
export { nineBallRules } from './nineBall.js';
export { tenBallRules } from './tenBall.js';
export {
  eightBallRules,
  evaluateEightBallShot,
  applyEightBallDecision,
  isIllegalEightBallBreak
} from './eightBall.js';

export {
  onePocketRules,
  evaluateOnePocketShot,
  applyOnePocketDecision,
  settleOnePocketStroke,
  requestChoosePocketDecision
} from './onePocket.js';

export { requestIllegalBreakRerackDecision } from './outcome.js';

export {
  createSettlementFault,
  isSettlementLocked,
  settlementFaultTip
} from './host/settlementGuard.js';

export { buildFoulInstruction } from './host/foulPresentation.js';
