/**
 * Pure coach heuristics — no React. Returns one tip or null.
 * Priority: ball-in-hand → push-out → hard-shot safety → open 8-ball → rotation shape.
 */
import {
  bihBreakTip,
  bihKitchenPlayTip,
  bihPlayTip,
  pushOutTip,
  pushOutRecommendedTip,
  safetyHardTip,
  rotationShapeTip,
  eightOpenTip
} from './coachCopy.js';

/** Geometry difficulty (0–1) at/above this → suggest safety when available. */
export const COACH_HARD_SHOT = 0.65;

/**
 * @typedef {object} CoachContext
 * @property {boolean} lessonOn
 * @property {boolean} [blocked]
 * @property {boolean} [isAnimating]
 * @property {boolean} [humanControlsBlocked]
 * @property {string} [phase] break|play
 * @property {boolean} [ballInHand]
 * @property {boolean} [allowPushOut]
 * @property {boolean} [pushOutAvailable]
 * @property {boolean} [pushOutOfferVisible]  UI card already up — skip duplicate tip
 * @property {boolean} [pushDeclined]  Chose Shoot Normally; still in push window
 * @property {boolean} [pushRecommended]  Layout heuristic says push is smarter
 * @property {string|null|undefined} [pushReason]  blocked|hard|null
 * @property {boolean} [isPushOut]
 * @property {boolean} [aimLocked]
 * @property {number|null|undefined} [shotDifficulty]
 * @property {boolean} [safetyIntent]
 * @property {boolean} [isEight]
 * @property {boolean} [isStraightPool]
 * @property {boolean} [isOnePocket]
 * @property {boolean} [isRotation]
 * @property {'kitchen'|'anywhere'|null|undefined} [cueRegion]
 * @property {boolean} [eightTableOpen] solids/stripes not assigned yet
 * @property {number|null|undefined} [lowestId]
 * @property {string} [gameLabel]
 */

/**
 * @param {CoachContext} ctx
 * @returns {{ key: string, text: string, repeat?: boolean, priority: number }|null}
 */
export function evaluateCoachTip(ctx) {
  if (!ctx?.lessonOn || ctx.blocked || ctx.isAnimating || ctx.humanControlsBlocked) {
    return null;
  }

  const phase = ctx.phase || 'play';
  const copyCtx = {
    gameLabel: ctx.gameLabel,
    lowestId: ctx.lowestId ?? null,
    isStraightPool: Boolean(ctx.isStraightPool),
    isEight: Boolean(ctx.isEight),
    isOnePocket: Boolean(ctx.isOnePocket),
    isRotation: Boolean(ctx.isRotation),
    pushReason: ctx.pushReason || null
  };

  // 1) Ball in hand — placement matters most (match foul region, not only break phase).
  if (ctx.ballInHand) {
    if (phase === 'break') {
      return { key: 'coach-bih-break', text: bihBreakTip(copyCtx), priority: 40 };
    }
    if (ctx.cueRegion === 'kitchen') {
      return { key: 'coach-bih-kitchen', text: bihKitchenPlayTip(copyCtx), repeat: true, priority: 40 };
    }
    return { key: 'coach-bih-play', text: bihPlayTip(copyCtx), repeat: true, priority: 40 };
  }

  // 2a) Declined push but layout still says push — stronger, sticky coach tip.
  if (
    ctx.allowPushOut
    && ctx.pushOutAvailable
    && ctx.pushDeclined
    && ctx.pushRecommended
    && !ctx.isPushOut
    && !ctx.pushOutOfferVisible
    && phase === 'play'
  ) {
    return {
      key: 'coach-push-out-recommended',
      text: pushOutRecommendedTip(copyCtx),
      repeat: true,
      priority: 38,
      escalation: true
    };
  }

  // 2b) Legal push-out window (generic) before / without the offer card.
  if (
    ctx.allowPushOut
    && ctx.pushOutAvailable
    && !ctx.isPushOut
    && !ctx.pushOutOfferVisible
    && !ctx.pushDeclined
    && phase === 'play'
  ) {
    // If we already know the leave is ugly, use the stronger recommend copy.
    if (ctx.pushRecommended) {
      return {
        key: 'coach-push-out-recommended',
        text: pushOutRecommendedTip(copyCtx),
        priority: 36
      };
    }
    return { key: 'coach-push-out', text: pushOutTip(copyCtx), priority: 35 };
  }

  // 3) Hard locked aim + safety games → suggest defense.
  const diff = ctx.shotDifficulty == null ? null : Number(ctx.shotDifficulty);
  if (
    (ctx.isEight || ctx.isStraightPool)
    && ctx.aimLocked
    && !ctx.safetyIntent
    && diff != null
    && diff >= COACH_HARD_SHOT
  ) {
    return {
      key: 'coach-safety-hard',
      text: safetyHardTip(copyCtx),
      repeat: true,
      priority: 25
    };
  }

  // 4) Open 8-Ball table after break.
  if (ctx.isEight && ctx.eightTableOpen && phase === 'play' && !ctx.aimLocked) {
    return { key: 'coach-eight-open', text: eightOpenTip(), priority: 20 };
  }

  // 5) Rotation: soft shape reminder once aim is still free.
  if (ctx.isRotation && phase === 'play' && !ctx.aimLocked) {
    return {
      key: 'coach-rotation-shape',
      text: rotationShapeTip(copyCtx),
      priority: 10
    };
  }

  return null;
}
