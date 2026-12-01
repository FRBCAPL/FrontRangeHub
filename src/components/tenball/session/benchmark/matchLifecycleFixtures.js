/**
 * Phase 4F.4 — race / next-game / clinch / rematch fixtures (Node + harness).
 * Mirrors session.phase4f4.test.js win injection patterns.
 */
import { createLocalPlaySession } from '../adapters/index.js';
import { attachTestHarness } from '../testHarness.js';
import { createCommandEnvelope, COMMAND_TYPES, SESSION_LIFECYCLE } from '../contracts.js';

export const MATCH_LIFECYCLE_FIXTURE_VERSION = '4f.4';

function host() {
  return { actorId: 'host', allowSystem: true, adapter: 'test' };
}

function dispatch(session, type, payload = {}) {
  const snap = session.getSnapshot();
  return session.dispatch(
    createCommandEnvelope({
      commandId: `mlf_${type}_${snap.stateVersion}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      expectedStateVersion: snap.stateVersion,
      payload
    }),
    host()
  );
}

function rotationBalls() {
  return Array.from({ length: 9 }, (_, i) => ({
    id: i + 1,
    pocketed: false,
    wasPocketedBeforeShot: false,
    visible: true,
    x: 200 + i,
    y: 150
  }));
}

function leaveBreak(harness) {
  return harness.injectPhysicalAndSettle({
    physical: {
      contactMade: true,
      firstBallHitId: 1,
      railAfterContact: true,
      objectCushionIds: [1],
      pocketed: [],
      table: { cueBall: { visible: true }, balls: rotationBalls() }
    },
    ctx: { isBreakShot: true }
  });
}

function moneyBallWin(harness) {
  leaveBreak(harness);
  const balls = rotationBalls().map((b) => (
    b.id === 9
      ? {
        ...b,
        pocketed: true,
        wasPocketedBeforeShot: false,
        visible: false,
        pocketedPocket: 'top-right'
      }
      : { ...b, pocketed: true, wasPocketedBeforeShot: true, visible: false }
  ));
  return harness.injectPhysicalAndSettle({
    physical: {
      contactMade: true,
      firstBallHitId: 9,
      railAfterContact: true,
      objectCushionIds: [9],
      pocketed: [{ id: 9, pocketId: 'top-right' }],
      table: { cueBall: { visible: true }, balls }
    },
    ctx: {
      isBreakShot: false,
      call: { ballId: 9, pocketId: 'top-right' },
      lowestIdAtStrokeStart: 9
    }
  });
}

function totalWins(wins) {
  return (wins?.[1] || 0) + (wins?.[2] || 0);
}

/**
 * Race-to-2 with fixed breaker seat 1 so the same shooter can clinch 2–0.
 * game1 → START_NEXT_GAME (wins preserved) → game2 clinch →
 * stale START_NEXT_GAME rejected → rematch START_MATCH resets scoreboard.
 */
export function runRaceToTwoFixture() {
  const session = createLocalPlaySession({
    discipline: 'nineball',
    matchFormat: { type: 'race', length: 2, breakRule: 'alternate' },
    players: [
      { id: 'p1', seat: 1, controller: 'human' },
      { id: 'p2', seat: 2, controller: 'human' }
    ]
  });
  const steps = [];
  const started = dispatch(session, COMMAND_TYPES.START_MATCH, { breakerSeat: 1 });
  steps.push({
    step: 'START_MATCH',
    ok: started.ok === true,
    wins: { ...session.getSnapshot().match.wins }
  });
  const harness = attachTestHarness(session);

  const g1 = moneyBallWin(harness);
  const afterG1 = session.getSnapshot();
  const winsAfterG1 = { ...afterG1.match.wins };
  steps.push({
    step: 'game1_terminal',
    ok: g1.ok === true && totalWins(winsAfterG1) === 1,
    life: afterG1.lifecycle,
    wins: winsAfterG1
  });

  if (afterG1.lifecycle !== SESSION_LIFECYCLE.GAME_COMPLETE) {
    steps.push({
      step: 'START_NEXT_GAME',
      ok: afterG1.lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE,
      reason: `life-${afterG1.lifecycle}`
    });
  } else {
    const next = dispatch(session, COMMAND_TYPES.START_NEXT_GAME, { breakerSeat: 1 });
    const afterNext = session.getSnapshot();
    steps.push({
      step: 'START_NEXT_GAME',
      ok: next.ok === true
        && afterNext.lifecycle === SESSION_LIFECYCLE.RACK_ACTIVE
        && JSON.stringify(afterNext.match.wins) === JSON.stringify(winsAfterG1),
      life: afterNext.lifecycle,
      wins: { ...afterNext.match.wins },
      winsPreserved: true
    });

    const g2 = moneyBallWin(harness);
    const afterG2 = session.getSnapshot();
    const clinched = afterG2.lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE
      || Boolean(afterG2.match.complete);
    steps.push({
      step: 'game2_clinch',
      ok: g2.ok === true && clinched,
      life: afterG2.lifecycle,
      wins: { ...afterG2.match.wins },
      matchComplete: clinched
    });
  }

  const staleNext = dispatch(session, COMMAND_TYPES.START_NEXT_GAME, { breakerSeat: 1 });
  steps.push({
    step: 'stale_START_NEXT_GAME_rejected',
    ok: staleNext.ok === false,
    reason: staleNext.reason || null
  });

  const rematch = dispatch(session, COMMAND_TYPES.START_MATCH, { breakerSeat: 2 });
  const afterRematch = session.getSnapshot();
  steps.push({
    step: 'rematch_START_MATCH',
    ok: rematch.ok === true
      && afterRematch.lifecycle === SESSION_LIFECYCLE.RACK_ACTIVE
      && totalWins(afterRematch.match.wins) === 0,
    life: afterRematch.lifecycle,
    wins: { ...afterRematch.match.wins },
    scoreboardReset: totalWins(afterRematch.match.wins) === 0
  });

  const staleAfterRematch = dispatch(session, COMMAND_TYPES.START_NEXT_GAME, { breakerSeat: 1 });
  steps.push({
    step: 'stale_callback_after_rematch_rejected',
    ok: staleAfterRematch.ok === false,
    reason: staleAfterRematch.reason || null
  });

  return {
    version: MATCH_LIFECYCLE_FIXTURE_VERSION,
    ok: steps.every((s) => s.ok === true),
    steps,
    finalWins: { ...session.getSnapshot().match.wins },
    finalLife: session.getSnapshot().lifecycle
  };
}

/**
 * Best-of-3: two wins → clinch → further START_NEXT_GAME rejected.
 */
export function runBestOfThreeClinchFixture() {
  const session = createLocalPlaySession({
    discipline: 'nineball',
    matchFormat: { type: 'bestof', length: 3, breakRule: 'alternate' },
    players: [
      { id: 'p1', seat: 1, controller: 'human' },
      { id: 'p2', seat: 2, controller: 'human' }
    ]
  });
  const steps = [];
  dispatch(session, COMMAND_TYPES.START_MATCH, { breakerSeat: 1 });
  const harness = attachTestHarness(session);

  moneyBallWin(harness);
  steps.push({
    step: 'game1',
    ok: totalWins(session.getSnapshot().match.wins) === 1,
    wins: { ...session.getSnapshot().match.wins },
    life: session.getSnapshot().lifecycle
  });

  if (session.getSnapshot().lifecycle === SESSION_LIFECYCLE.GAME_COMPLETE) {
    dispatch(session, COMMAND_TYPES.START_NEXT_GAME, { breakerSeat: 1 });
    moneyBallWin(harness);
  }

  const snap = session.getSnapshot();
  steps.push({
    step: 'clinch',
    ok: snap.lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE || Boolean(snap.match.complete),
    wins: { ...snap.match.wins },
    life: snap.lifecycle
  });

  const denied = dispatch(session, COMMAND_TYPES.START_NEXT_GAME, { breakerSeat: 1 });
  steps.push({
    step: 'post_clinch_START_NEXT_GAME_rejected',
    ok: denied.ok === false,
    reason: denied.reason || null
  });

  return {
    version: MATCH_LIFECYCLE_FIXTURE_VERSION,
    ok: steps.every((s) => s.ok === true),
    steps
  };
}
