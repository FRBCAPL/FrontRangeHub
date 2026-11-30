/**
 * Phase 4F.2 — read-only BIH / cue placement preview validation.
 * Does not mutate authoritative table state.
 */
import { validateCuePlacement } from '../cuePlacementRules.js';

export const BIH_PREVIEW_VERSION = '4f.2';

/**
 * @param {object} args
 * @param {object} args.table  current table (from snapshot or render)
 * @param {number} args.x
 * @param {number} args.y
 * @param {'kitchen'|'anywhere'} [args.region]
 */
export function previewCuePlacement({ table, x, y, region = 'anywhere' }) {
  const checked = validateCuePlacement({ table, x, y, region });
  return Object.freeze({
    version: BIH_PREVIEW_VERSION,
    ok: checked.ok,
    errors: Object.freeze([...(checked.errors || [])]),
    inKitchen: Boolean(checked.inKitchen),
    /** Presentation hint — illegal positions should be visually distinct. */
    visual: checked.ok ? 'legal' : 'illegal'
  });
}
