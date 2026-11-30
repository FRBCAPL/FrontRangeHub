/**
 * Phase 4F.3 — project session table/gameplay into host view-model fields.
 * Does not mutate authoritative session state.
 */
import { PHASES } from '../../turnStateMachine.js';

export const SYNC_HOST_VIEW_VERSION = '4f.3';

function mapLifecycleToPhase(lifecycle, rulesPhase) {
  if (rulesPhase === 'break' || rulesPhase === 'play') return rulesPhase;
  if (lifecycle === 'shot_in_flight') return PHASES.PLAY;
  if (lifecycle === 'game_complete' || lifecycle === 'match_complete') return PHASES.END;
  return rulesPhase || PHASES.BREAK;
}

/**
 * Build a partial gameState patch from render + gameplay projections.
 */
export function buildHostViewPatch({ renderProj = null, gameplayProj = null, prev = {} } = {}) {
  const patch = {};
  if (renderProj) {
    if (renderProj.cueBall) {
      patch.cueBall = {
        ...(prev.cueBall || {}),
        ...renderProj.cueBall,
        vx: renderProj.cueBall.vx ?? 0,
        vy: renderProj.cueBall.vy ?? 0,
        visible: renderProj.cueBall.visible !== false,
        isMoving: Boolean(renderProj.cueBall.isMoving)
      };
    }
    if (Array.isArray(renderProj.balls)) {
      patch.balls = renderProj.balls.map((b) => ({ ...b }));
    }
  }
  if (gameplayProj) {
    patch.isAnimating = gameplayProj.lifecycle === 'shot_in_flight';
    if (gameplayProj.shooter != null) patch.currentPlayer = gameplayProj.shooter;
    patch.gamePhase = mapLifecycleToPhase(gameplayProj.lifecycle, gameplayProj.phase);
    patch.ballInHand = Boolean(gameplayProj.ballInHand);
    if (gameplayProj.cueRegion === 'kitchen') patch.scratchOccurred = true;
    if (gameplayProj.cueRegion === 'anywhere') patch.scratchOccurred = false;
  } else if (renderProj?.source === 'flight') {
    patch.isAnimating = true;
  }
  return patch;
}

export function mapPendingDecisionToHostFlags(pending) {
  if (!pending) {
    return {
      showPushOutDecision: false,
      showIllegalPocketOption: false,
      showIllegalBreakOption: false,
      pendingDecision: null
    };
  }
  const kind = pending.kind || pending.type || '';
  return {
    showPushOutDecision: kind === 'push_out_choice' || kind === 'push-out',
    showIllegalPocketOption: kind === 'illegal_pocket' || kind === 'illegal_table',
    showIllegalBreakOption: kind === 'illegal_break',
    pendingDecision: pending
  };
}
