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
    // Sole owner of isAnimating. Do not let render/flight frames set this —
    // a late flight projection after settle was leaving isAnimating true and
    // hiding aim lines for the rest of the rack.
    patch.isAnimating = gameplayProj.lifecycle === 'shot_in_flight';
    // Coerce seat to 1|2 — string "2" would break `currentPlayer === 2` computer checks.
    if (gameplayProj.shooter != null) {
      patch.currentPlayer = Number(gameplayProj.shooter) === 2 ? 2 : 1;
    }
    patch.gamePhase = mapLifecycleToPhase(gameplayProj.lifecycle, gameplayProj.phase);
    patch.ballInHand = Boolean(gameplayProj.ballInHand);
    // Kitchen outline / kitchen BIH drag: only true scratch kitchen BIH.
    // Opening break also uses cueRegion=kitchen but is NOT a scratch — and after
    // BEGIN_SHOT region clears to null, so we must not leave scratchOccurred sticky.
    patch.scratchOccurred = Boolean(gameplayProj.ballInHand)
      && gameplayProj.cueRegion === 'kitchen'
      && gameplayProj.phase !== 'break';
  }
  return patch;
}

export function mapPendingDecisionToHostFlags(pending) {
  if (!pending) {
    return {
      showPushOutDecision: false,
      showIllegalPocketOption: false,
      showIllegalBreakOption: false,
      showPocketChoice: false,
      pendingDecision: null
    };
  }
  const kind = pending.kind || pending.type || '';
  return {
    showPushOutDecision:
      kind === 'push-out-accept-return'
      || kind === 'push_out_choice'
      || kind === 'push-out',
    showIllegalPocketOption:
      kind === 'illegal-pocket-accept'
      || kind === 'illegal_pocket'
      || kind === 'illegal_table',
    // Exact 8-ball CSI kind only — never match One Pocket choose-pocket.
    showIllegalBreakOption: kind === 'illegal-break-rerack',
    showPocketChoice: kind === 'choose-pocket',
    // Straight Pool decisions
    showOpeningBreakViolation: kind === 'opening-break-violation',
    showDeliberateFoulChoice: kind === 'deliberate-foul-choice',
    pendingDecision: pending
  };
}
