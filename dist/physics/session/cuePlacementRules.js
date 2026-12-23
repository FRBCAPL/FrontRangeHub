/**
 * Phase 4E — cue placement validation for PLACE_CUE.
 * Presentation may animate drag; authority rejects illegal commits.
 */
import {
  BALL_RADIUS,
  KITCHEN_LEFT,
  KITCHEN_RIGHT,
  KITCHEN_TOP,
  KITCHEN_BOTTOM
} from '../constants.js';

const FELT_LEFT = 30;
const FELT_RIGHT = 570.77;
const FELT_TOP = 24.5;
const FELT_BOTTOM = 270.18;

export const CUE_PLACEMENT_VERSION = '4f.1';

/**
 * Approved 4F.1 behavior (intentional improvement vs shipping lax overlaps):
 * - Drag preview may be permissive (presentation / 4F.2).
 * - Commit rejects overlaps and kitchen violations.
 * - Rejected commits must not consume ball-in-hand rights.
 */

/**
 * @param {object} args
 * @param {number} args.x
 * @param {number} args.y
 * @param {object} args.table
 * @param {'kitchen'|'anywhere'|null} [args.region]
 * @param {boolean} [args.requireBallInHand]
 */
export function validateCuePlacement({
  x,
  y,
  table,
  region = 'anywhere',
  requireBallInHand = false
}) {
  const errors = [];
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { ok: false, errors: ['place-cue-requires-finite-x-y'] };
  }
  if (requireBallInHand && !table?.cueBall?.ballInHand && region !== 'kitchen') {
    // Break kitchen placement may not set ballInHand flag yet — allow kitchen region explicitly.
    if (region !== 'kitchen') {
      errors.push('ball-in-hand-required');
    }
  }

  const inKitchen = x >= KITCHEN_LEFT + BALL_RADIUS
    && x <= KITCHEN_RIGHT - BALL_RADIUS
    && y >= KITCHEN_TOP + BALL_RADIUS
    && y <= KITCHEN_BOTTOM - BALL_RADIUS;

  if (region === 'kitchen' && !inKitchen) {
    errors.push('kitchen-restriction-violated');
  }

  const onFelt = x >= FELT_LEFT + BALL_RADIUS
    && x <= FELT_RIGHT - BALL_RADIUS
    && y >= FELT_TOP + BALL_RADIUS
    && y <= FELT_BOTTOM - BALL_RADIUS;
  if (!onFelt) {
    errors.push('cue-off-felt');
  }

  const live = (table?.balls || []).filter((b) => b.visible && !b.pocketed
    && Number.isFinite(b.x) && Number.isFinite(b.y));
  const gap = BALL_RADIUS * 2 + 1;
  const hit = live.find((b) => Math.hypot(b.x - x, b.y - y) < gap);
  if (hit) {
    errors.push(`cue-overlaps-ball-${hit.id}`);
  }

  return errors.length ? { ok: false, errors } : { ok: true, inKitchen };
}
