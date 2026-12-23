/**
 * Test-only harness for injecting PhysicalShotResult.
 * NOT a player command. NOT for multiplayer clients.
 * Import from this module only — not from session/index.js.
 *
 * Phase 4C: uses the same prepareAtomicSettlement + commit path as live shots
 * (exactly-once shotId, placement applied before commit).
 */
import { createPhysicalShotResult } from '../rules/index.js';
import { prepareAtomicSettlement } from './settleShot.js';
import { clonePhysicalTable } from './physicalTable.js';

/** @deprecated import path marker — not registered in COMMAND_TYPES */
export const TEST_ONLY_INJECT_PHYSICAL = 'TEST_ONLY_INJECT_PHYSICAL';

let injectSeq = 0;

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
   * @param {string} [args.shotId]
   */
  function injectPhysicalAndSettle(args = {}) {
    const snap = session.getSnapshot();
    const rules = session._internal.getAuthRules();
    if (!rules) {
      throw new Error('injectPhysicalAndSettle requires an active rules state (START_MATCH first)');
    }
    injectSeq += 1;
    const shotId = args.shotId || `${snap.sessionId}_inject_${injectSeq}`;
    const physical = createPhysicalShotResult(args.physical || {});

    // Prefer physical.table when provided; else current session table.
    const physicsTable = physical.table?.balls
      ? {
        ...clonePhysicalTable(snap.table),
        balls: physical.table.balls.map((b) => ({ ...b })),
        cueBall: physical.table.cueBall
          ? { ...physical.table.cueBall }
          : clonePhysicalTable(snap.table).cueBall,
        completeBallList: true
      }
      : clonePhysicalTable(snap.table);

    const preShotContext = {
      shotId,
      rulesPhase: rules.phase,
      shooter: rules.shooter,
      rulesStateVersion: rules.stateVersion,
      disciplineId: rules.disciplineId,
      rulesSnapshot: rules,
      intent: {
        call: rules.call || { ballId: null, pocketId: null },
        isPushOut: Boolean(args.ctx?.isPushOutStroke)
      },
      table: clonePhysicalTable(snap.table),
      ...(args.ctx || {})
    };

    const prepared = prepareAtomicSettlement({
      discipline: snap.discipline,
      rulesState: rules,
      physical,
      preShotContext: {
        ...preShotContext,
        rulesPhase: args.ctx?.isBreakShot
          ? 'break'
          : (args.ctx?.rulesPhase || rules.phase),
        intent: {
          call: args.ctx?.call || rules.call || { ballId: null, pocketId: null },
          isPushOut: Boolean(args.ctx?.isPushOutStroke)
        }
      },
      physicsTable,
      shotId,
      ctxOverrides: args.ctx || null
    });

    if (!prepared.ok) {
      const faulted = session._internal.lockSettlementFault({
        errors: prepared.errors,
        notes: prepared.diagnostic?.notes,
        outcomes: prepared.diagnostic?.outcomes,
        shotId,
        stage: prepared.diagnostic?.stage,
        diagnostic: prepared.diagnostic
      });
      return {
        ok: false,
        kind: TEST_ONLY_INJECT_PHYSICAL,
        token,
        snapshot: faulted.snapshot || session.getSnapshot(),
        errors: prepared.errors
      };
    }

    const snapshot = session._internal.commitSettlementProposal(prepared.proposal);
    return {
      ok: true,
      kind: TEST_ONLY_INJECT_PHYSICAL,
      token,
      snapshot,
      outcomes: prepared.proposal.outcomes,
      timings: prepared.timings
    };
  }

  /**
   * Test-only cue metadata patch (BIH / placementCommitted gates).
   * Not a player command — never expose via session/index.
   */
  function patchCueBallForTest(patch = {}) {
    if (typeof session._internal?.patchCueBall !== 'function') {
      throw new Error('session._internal.patchCueBall unavailable');
    }
    return session._internal.patchCueBall(patch);
  }

  return {
    token,
    kind: TEST_ONLY_INJECT_PHYSICAL,
    injectPhysicalAndSettle,
    patchCueBallForTest,
    /** Expose for tests that assert isolation from dispatch surface */
    isPlayerCommand: false
  };
}
