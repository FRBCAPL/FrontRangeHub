/**
 * Test-only harness for injecting PhysicalShotResult.
 * NOT a player command. NOT for multiplayer clients.
 * Import from this module only — not from session/index.js.
 */
import { createPhysicalShotResult } from '../rules/index.js';
import { getDisciplineRules } from '../rules/index.js';
import { prepareSettlementProposal } from './settleBoundary.js';

/** @deprecated import path marker — not registered in COMMAND_TYPES */
export const TEST_ONLY_INJECT_PHYSICAL = 'TEST_ONLY_INJECT_PHYSICAL';

/**
 * Bind test-only helpers onto a session created by createGameSession.
 * @param {ReturnType<import('./createGameSession.js').createGameSession>} session
 * @param {{ token?: string }} [opts]
 */
export function attachTestHarness(session, opts = {}) {
  const token = opts.token || 'phase4a-test-harness';
  if (!session || typeof session.dispatch !== 'function') {
    throw new Error('attachTestHarness requires a session');
  }

  /**
   * Evaluate rules from an injected PhysicalShotResult and atomically commit
   * (or fault) through the settlement boundary.
   * @param {object} args
   * @param {object} args.physical  PhysicalShotResult partial or full
   * @param {object} [args.ctx]  ShotContext fields
   */
  function injectPhysicalAndSettle(args = {}) {
    const rules = session._internal.getAuthRules();
    if (!rules) {
      throw new Error('injectPhysicalAndSettle requires an active rules state (START_MATCH first)');
    }
    const mod = getDisciplineRules(rules.disciplineId);
    const physical = createPhysicalShotResult(args.physical || {});
    const outcomes = mod.evaluateShot(rules, physical, {
      isBreakShot: rules.phase === 'break',
      ...((args.ctx) || {})
    });
    const prepared = prepareSettlementProposal({
      rulesState: rules,
      outcomes,
      tableState: session.getSnapshot().table
    });
    if (!prepared.ok) {
      return {
        ok: false,
        kind: TEST_ONLY_INJECT_PHYSICAL,
        token,
        snapshot: session._internal.lockSettlementFault({
          errors: prepared.errors,
          notes: prepared.notes,
          outcomes
        }),
        errors: prepared.errors
      };
    }
    const snapshot = session._internal.commitSettlementProposal(prepared.proposal);
    return {
      ok: true,
      kind: TEST_ONLY_INJECT_PHYSICAL,
      token,
      snapshot,
      outcomes: prepared.proposal.outcomes
    };
  }

  return {
    token,
    kind: TEST_ONLY_INJECT_PHYSICAL,
    injectPhysicalAndSettle,
    /** Expose for tests that assert isolation from dispatch surface */
    isPlayerCommand: false
  };
}
