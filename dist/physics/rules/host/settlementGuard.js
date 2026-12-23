/**
 * Invalid-plan recovery contract (Phase 3B carry-forward / 3C).
 *
 * Guarantees when validate/apply rejects a batch:
 * 1. No authoritative RulesState mutation (caller must not commit).
 * 2. Shooting must be blocked until safe recovery.
 * 3. Diagnostic payload is serializable for reproduction.
 * 4. Safe recovery today = restart the rack (Phase 4: session controller).
 */

/**
 * @typedef {object} SettlementFault
 * @property {true} locked
 * @property {'invalid-rules-plan'} reason
 * @property {string[]} errors
 * @property {string[]} [notes]
 * @property {object} diagnostic
 * @property {number} at
 */

/**
 * Build a fault record. Does not mutate game state.
 * @param {object} args
 * @param {string[]} args.errors
 * @param {string[]} [args.notes]
 * @param {object} [args.rulesStateBefore]
 * @param {object} [args.physical]
 * @param {object} [args.shotContext]
 * @param {object[]} [args.outcomes]
 * @param {string} [args.disciplineId]
 */
export function createSettlementFault({
  errors,
  notes = [],
  rulesStateBefore = null,
  physical = null,
  shotContext = null,
  outcomes = null,
  disciplineId = null
}) {
  return {
    locked: true,
    reason: 'invalid-rules-plan',
    errors: [...(errors || ['unknown'])],
    notes: [...notes],
    at: Date.now(),
    diagnostic: {
      disciplineId,
      errors: [...(errors || [])],
      notes: [...notes],
      rulesStateBefore,
      physical,
      shotContext,
      outcomes
    }
  };
}

/**
 * True when the host must refuse new strokes.
 * @param {SettlementFault|null|undefined} fault
 */
export function isSettlementLocked(fault) {
  return Boolean(fault?.locked);
}

/**
 * Human tip for instructional + recovery guidance.
 * @param {SettlementFault} fault
 */
export function settlementFaultTip(fault) {
  const codes = (fault?.errors || []).join(', ') || 'unknown';
  return (
    `Rules settlement rejected (${codes}). `
    + `No score or turn changes were applied. `
    + `Shooting is locked — use Restart rack to recover safely.`
  );
}
