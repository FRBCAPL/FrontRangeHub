/**
 * Phase 4F.4 — controlled decision fixtures for harness + Node tests.
 * Deterministic injects; not production gameplay authority.
 */
import { createLocalPlaySession } from '../adapters/index.js';
import { createGameSession } from '../createGameSession.js';
import { attachTestHarness } from '../testHarness.js';
import { createCommandEnvelope, COMMAND_TYPES, SESSION_LIFECYCLE } from '../contracts.js';
import { DECISION_OPTION_CATALOG, catalogEntryForKind } from '../host/decisionOptionCatalog.js';
import { mapPendingDecisionToHostFlags } from '../host/syncHostViewFromSession.js';

export const DECISION_FIXTURE_VERSION = '4f.4';

/** Shipping button labels (presentation only — option ids remain authoritative). */
export const DECISION_OPTION_LABELS = Object.freeze({
  'accept-table': 'Accept Table / Take the table',
  'return-shot': 'Give shot back',
  'shooter-again': 'Require Re-Shot',
  'incoming-breaks': 'I break the re-rack',
  'original-breaks': 'Original breaker breaks again',
  'bottom-left': 'Bottom-left foot pocket',
  'bottom-right': 'Bottom-right foot pocket',
  'require-rerack': 'Require re-rack',
  'kitchen-bih': 'Ball in hand behind the head string'
});

function hostCtx() {
  return { actorId: 'host', allowSystem: true, adapter: 'test' };
}

function start(session, breakerSeat = 1) {
  const snap = session.getSnapshot();
  return session.dispatch(
    createCommandEnvelope({
      commandId: `df_start_${snap.stateVersion}_${Math.random().toString(36).slice(2, 6)}`,
      type: COMMAND_TYPES.START_MATCH,
      expectedStateVersion: snap.stateVersion,
      payload: { breakerSeat }
    }),
    hostCtx()
  );
}

function rotationBalls(n = 9) {
  return Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    pocketed: false,
    wasPocketedBeforeShot: false,
    visible: true,
    x: 200 + i * 8,
    y: 150
  }));
}

function eightBalls() {
  return Array.from({ length: 15 }, (_, i) => ({
    id: i + 1,
    pocketed: false,
    wasPocketedBeforeShot: false,
    visible: true,
    x: 200 + (i % 5) * 10,
    y: 140 + Math.floor(i / 5) * 12
  }));
}

function leaveBreak(harness, balls) {
  // Legal 9-Ball break (no pocket): ≥4 object cushions so push-out can open.
  return harness.injectPhysicalAndSettle({
    physical: {
      contactMade: true,
      firstBallHitId: 1,
      railAfterContact: true,
      objectCushionIds: [1, 2, 3, 4],
      pocketed: [],
      table: { cueBall: { visible: true }, balls }
    },
    ctx: { isBreakShot: true }
  });
}

/**
 * @param {'push-out-accept-return'|'illegal-pocket-accept'|'illegal-break-rerack'|'choose-pocket'} kind
 */
export function raiseDecisionFixture(kind) {
  const entry = catalogEntryForKind(kind);
  if (!entry) return { ok: false, reason: 'unknown-kind' };

  if (kind === 'choose-pocket') {
    const session = createGameSession({
      discipline: 'onepocket',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'human' }
      ]
    });
    const started = start(session, 1);
    if (!started.ok) return { ok: false, reason: 'start-failed', errors: started.errors };
    const pending = session.getSnapshot().pendingDecision;
    return {
      ok: Boolean(pending && pending.kind === kind),
      session,
      pending,
      flags: mapPendingDecisionToHostFlags(pending),
      entry
    };
  }

  if (kind === 'illegal-break-rerack') {
    const session = createLocalPlaySession({
      discipline: 'eightball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'human' }
      ]
    });
    start(session, 1);
    const harness = attachTestHarness(session);
    const illegal = harness.injectPhysicalAndSettle({
      physical: {
        contactMade: true,
        firstBallHitId: 1,
        railAfterContact: false,
        objectCushionIds: [],
        pocketed: [],
        table: { cueBall: { visible: true }, balls: eightBalls() }
      },
      ctx: { isBreakShot: true }
    });
    const pending = session.getSnapshot().pendingDecision;
    return {
      ok: illegal.ok && pending?.kind === kind,
      session,
      harness,
      pending,
      flags: mapPendingDecisionToHostFlags(pending),
      entry,
      errors: illegal.errors
    };
  }

  if (kind === 'push-out-accept-return') {
    const session = createLocalPlaySession({
      discipline: 'nineball',
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'human' }
      ]
    });
    start(session, 1);
    const harness = attachTestHarness(session);
    leaveBreak(harness, rotationBalls(9));
    if (!session.getSnapshot().rules.pushOut?.available) {
      return { ok: false, reason: 'no-push-out', session, entry };
    }
    const push = harness.injectPhysicalAndSettle({
      physical: {
        contactMade: false,
        firstBallHitId: null,
        railAfterContact: false,
        objectCushionIds: [],
        pocketed: [],
        table: { cueBall: { visible: true }, balls: rotationBalls(9) }
      },
      ctx: { isBreakShot: false, isPushOutStroke: true }
    });
    const pending = session.getSnapshot().pendingDecision;
    return {
      ok: push.ok && pending?.kind === kind,
      session,
      harness,
      pending,
      flags: mapPendingDecisionToHostFlags(pending),
      entry,
      errors: push.errors
    };
  }

  if (kind === 'opening-break-violation') {
    const session = createLocalPlaySession({
      discipline: 'straightpool',
      matchFormat: { type: 'single', length: 1, breakRule: 'alternate', pointsToWin: 25 },
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'human' }
      ]
    });
    start(session, 1);
    const harness = attachTestHarness(session);
    const balls = eightBalls();
    const injected = harness.injectPhysicalAndSettle({
      physical: {
        contactMade: true,
        firstBallHitId: 1,
        railAfterContact: false,
        cueRailAfterContact: false,
        objectCushionIds: [1],
        pocketed: [],
        table: { cueBall: { visible: true, x: 200, y: 150 }, balls }
      },
      ctx: { isBreakShot: true, call: { ballId: null, pocketId: null } }
    });
    const pending = session.getSnapshot().pendingDecision;
    return {
      ok: injected.ok && pending?.kind === kind,
      session,
      harness,
      pending,
      flags: mapPendingDecisionToHostFlags(pending),
      entry,
      errors: injected.errors
    };
  }

  if (kind === 'deliberate-foul-choice') {
    const session = createLocalPlaySession({
      discipline: 'straightpool',
      matchFormat: { type: 'single', length: 1, breakRule: 'alternate', pointsToWin: 25 },
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'human' }
      ]
    });
    start(session, 1);
    const harness = attachTestHarness(session);
    // Clear opening-break requirement with a legal cushion break first.
    const balls = eightBalls();
    harness.injectPhysicalAndSettle({
      physical: {
        contactMade: true,
        firstBallHitId: 1,
        railAfterContact: true,
        cueRailAfterContact: true,
        objectCushionIds: [1, 2],
        pocketed: [],
        table: { cueBall: { visible: true, x: 220, y: 150 }, balls }
      },
      ctx: { isBreakShot: true, call: { ballId: null, pocketId: null } }
    });
    const injected = harness.injectPhysicalAndSettle({
      physical: {
        contactMade: true,
        firstBallHitId: 1,
        railAfterContact: true,
        objectCushionIds: [1],
        pocketed: [],
        table: { cueBall: { visible: true, x: 240, y: 150 }, balls }
      },
      ctx: {
        isBreakShot: false,
        deliberateFoul: true,
        call: { ballId: 1, pocketId: 'top-left' }
      }
    });
    const pending = session.getSnapshot().pendingDecision;
    return {
      ok: injected.ok && pending?.kind === kind,
      session,
      harness,
      pending,
      flags: mapPendingDecisionToHostFlags(pending),
      entry,
      errors: injected.errors
    };
  }

  // illegal-pocket-accept (tenball call-shot)
  const session = createLocalPlaySession({
    discipline: 'tenball',
    players: [
      { id: 'p1', seat: 1, controller: 'human' },
      { id: 'p2', seat: 2, controller: 'human' }
    ]
  });
  start(session, 1);
  const harness = attachTestHarness(session);
  leaveBreak(harness, rotationBalls(10));
  const balls = rotationBalls(10).map((b) => (
    b.id === 2
      ? { ...b, pocketed: true, visible: false, pocketedPocket: 'top-left' }
      : b
  ));
  const illegal = harness.injectPhysicalAndSettle({
    physical: {
      contactMade: true,
      firstBallHitId: 1,
      railAfterContact: true,
      objectCushionIds: [1],
      pocketed: [{ id: 2, pocketId: 'top-left' }],
      table: { cueBall: { visible: true }, balls }
    },
    ctx: {
      isBreakShot: false,
      callShot: true,
      call: { ballId: 1, pocketId: 'bottom-right' },
      lowestIdAtStrokeStart: 1
    }
  });
  const pending = session.getSnapshot().pendingDecision;
  return {
    ok: illegal.ok && session.getSnapshot().lifecycle === SESSION_LIFECYCLE.AWAITING_DECISION,
    session,
    harness,
    pending,
    flags: mapPendingDecisionToHostFlags(pending),
    entry,
    errors: illegal.errors
  };
}

/** Resolve using the same envelope shape as phase4f4 Node tests. */
export function resolveDecisionOption(session, pending, option) {
  if (!session || !pending) return { ok: false, reason: 'missing' };
  const snap = session.getSnapshot();
  const actorId = pending.toPlayer === 2 ? 'p2' : 'p1';
  return session.dispatch(
    createCommandEnvelope({
      commandId: `df_resolve_${option}_${snap.stateVersion}`,
      type: COMMAND_TYPES.RESOLVE_DECISION,
      expectedStateVersion: snap.stateVersion,
      payload: { decisionId: pending.id, option }
    }),
    { actorId, adapter: 'local' }
  );
}

export function listCatalogForHarness() {
  return DECISION_OPTION_CATALOG.map((e) => ({
    kind: e.kind,
    options: [...e.options],
    hostFlag: e.hostFlag,
    notes: e.notes,
    disciplines: [...e.disciplines]
  }));
}
