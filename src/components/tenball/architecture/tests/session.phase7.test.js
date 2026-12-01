/**
 * Phase 7 — Straight Pool (14.1 Continuous) focused fixtures.
 * CSI Official Rules §6 (official_rules_of_csi__08122025.pdf).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createGameSession } from '../../session/createGameSession.js';
import { createCommandEnvelope, COMMAND_TYPES } from '../../session/contracts.js';
import { createPhysicalShotResult, FOUL_CODES, DECISION_KINDS } from '../../rules/contracts.js';
import {
  meetsOpeningBreakRequirement,
  resolveSubsequentRackPlacement,
  CUE_ZONE,
  FIFTEENTH_ZONE,
  PLACE,
  normalizePointsToWin,
  hasReachedPointsToWin,
  DEFAULT_POINTS_TO_WIN
} from '../../rules/straightPoolLogic.js';
import { evaluateStraightPoolShot, createInitialStraightPoolState } from '../../rules/straightPool.js';
import { applyStraightSubsequentRack } from '../../session/straightPoolPlacement.js';
import { createStraightPoolRack, createStraightPoolSubsequentRack, GAME_STRAIGHT } from '../../gameRules.js';
import { getDisciplineRules } from '../../rules/registry.js';

const SEED = 'phase7-straight-2026';

function dispatch(session, type, payload = {}, actorId = 'host') {
  const snap = session.getSnapshot();
  return session.dispatch(
    createCommandEnvelope({
      commandId: `p7_${type}_${snap.stateVersion}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      expectedStateVersion: snap.stateVersion,
      payload
    }),
    { actorId, allowSystem: true, adapter: 'phase7-test' }
  );
}

function boot(pointsToWin = 25) {
  const session = createGameSession({
    discipline: 'straightpool',
    matchFormat: { type: 'single', length: 1, breakRule: 'alternate', pointsToWin },
    matchSeed: SEED,
    players: [
      { id: 'p1', seat: 1, controller: 'human' },
      { id: 'p2', seat: 2, controller: 'human' }
    ]
  });
  assert.equal(
    dispatch(session, COMMAND_TYPES.START_MATCH, { breakerSeat: 1 }).ok,
    true
  );
  return session;
}

function physical(partial = {}) {
  return createPhysicalShotResult({
    contactMade: true,
    railAfterContact: true,
    cueRailAfterContact: true,
    objectCushionIds: [1, 2],
    firstBallHitId: 1,
    pocketed: [],
    cueScratched: false,
    table: {
      cueBall: { x: 100, y: 150, visible: true },
      balls: Array.from({ length: 15 }, (_, i) => ({
        id: i + 1,
        x: 400 + i,
        y: 150,
        visible: true,
        pocketed: false
      }))
    },
    ...partial
  });
}

describe('Phase 7 — Straight Pool helpers (CSI §6)', () => {
  it('defaults casual points-to-win to 25', () => {
    assert.equal(DEFAULT_POINTS_TO_WIN, 25);
    assert.equal(normalizePointsToWin(0), 25);
    assert.equal(normalizePointsToWin(150), 150);
  });

  it('opening break requires called pocket OR cue+2 object cushions after contact (6-3)', () => {
    assert.equal(meetsOpeningBreakRequirement({
      contactMade: true,
      cueRailAfterContact: true,
      objectCushionIds: [1, 2],
      calledBallPocketed: false
    }), true);
    assert.equal(meetsOpeningBreakRequirement({
      contactMade: true,
      cueRailAfterContact: true,
      objectCushionIds: [1],
      calledBallPocketed: false
    }), false);
    assert.equal(meetsOpeningBreakRequirement({
      contactMade: true,
      cueRailAfterContact: false,
      objectCushionIds: [1, 2, 3],
      calledBallPocketed: true
    }), true);
  });

  it('Figure 6-2 interference matrix covers official cases', () => {
    const a = resolveSubsequentRackPlacement(CUE_ZONE.ELSEWHERE, FIFTEENTH_ZONE.IN_RACK);
    assert.equal(a.fifteenth, PLACE.HEAD);
    assert.equal(a.cue, PLACE.STAY);

    const b = resolveSubsequentRackPlacement(CUE_ZONE.BLOCKING_HEAD, FIFTEENTH_ZONE.IN_RACK);
    assert.equal(b.fifteenth, PLACE.CENTER);

    const c = resolveSubsequentRackPlacement(CUE_ZONE.IN_RACK, FIFTEENTH_ZONE.IN_RACK);
    assert.equal(c.fifteenth, PLACE.FOOT);
    assert.equal(c.cue, PLACE.KITCHEN);
    assert.equal(c.fullFifteenRack, true);

    const d = resolveSubsequentRackPlacement(CUE_ZONE.ELSEWHERE, FIFTEENTH_ZONE.POCKETED);
    assert.equal(d.fifteenth, PLACE.FOOT);
    assert.equal(d.fullFifteenRack, true);

    const e = resolveSubsequentRackPlacement(CUE_ZONE.IN_RACK, FIFTEENTH_ZONE.ELSEWHERE);
    assert.equal(e.cue, PLACE.KITCHEN);
    assert.equal(e.fifteenth, PLACE.STAY);
  });

  it('opening rack places 1 and 5 on rear corners (6-2)', () => {
    const balls = createStraightPoolRack(() => 0.42);
    assert.equal(balls.length, 15);
    const spots = balls.slice().sort((a, b) => a.x - b.x || a.y - b.y);
    const back = balls.filter((b) => b.id === 1 || b.id === 5);
    assert.equal(back.length, 2);
    const one = balls.find((b) => b.id === 1);
    const five = balls.find((b) => b.id === 5);
    // Breaker's right (larger y) = 1; left (smaller y) = 5
    assert.ok(one.y > five.y, '1 should be on breaker-right rear corner');
  });

  it('subsequent rack leaves apex vacant with 14 balls (6-8)', () => {
    const ids = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
    const racked = createStraightPoolSubsequentRack(ids, () => 0.3);
    assert.equal(racked.length, 14);
    // No ball exactly on foot spot apex (allow jitter).
    const onApex = racked.filter((b) => Math.hypot(b.x - 450, b.y - 150) < 2);
    assert.equal(onApex.length, 0);
  });

  it('negative scores allowed; points clinch (6-14 / 6-1)', () => {
    assert.equal(hasReachedPointsToWin({ 1: -3, 2: 0 }, 25), null);
    assert.equal(hasReachedPointsToWin({ 1: 25, 2: 10 }, 25), 1);
    assert.equal(hasReachedPointsToWin({ 1: 24, 2: 50 }, 50), 2);
  });
});

describe('Phase 7 — Straight Pool rules evaluateShot', () => {
  it('registers in discipline registry', () => {
    const mod = getDisciplineRules('straightpool');
    assert.equal(mod.id, GAME_STRAIGHT);
  });

  it('opening break violation is −2 and requests opponent decision (6-4)', () => {
    const state = createInitialStraightPoolState({ pointsToWin: 25 });
    const outcomes = evaluateStraightPoolShot(
      state,
      physical({
        contactMade: true,
        cueRailAfterContact: false,
        objectCushionIds: [1],
        pocketed: []
      }),
      { call: { ballId: null, pocketId: null }, isBreakShot: true }
    );
    const delta = outcomes.find((o) => o.type === 'score-delta');
    assert.equal(delta?.delta, -2);
    const decision = outcomes.find((o) => o.type === 'request-decision');
    assert.equal(decision?.decision?.kind, DECISION_KINDS.OPENING_BREAK_VIOLATION);
    // Must NOT bump successive fouls for pure violation (6-4-2).
    const fouls = outcomes.find((o) => o.type === 'patch-state' && o.patch?.consecutiveFouls);
    assert.equal(fouls, undefined);
  });

  it('standard foul is −1 and may go negative (6-13 / 6-14)', () => {
    const state = createInitialStraightPoolState({ pointsToWin: 25 });
    state.phase = 'play';
    state.straight.openingBreakPending = false;
    state.straight.requiresOpeningBreak = false;
    state.scores = { 1: 0, 2: 0 };
    const outcomes = evaluateStraightPoolShot(
      state,
      physical({
        contactMade: false,
        cueRailAfterContact: false,
        objectCushionIds: [],
        firstBallHitId: null,
        pocketed: []
      }),
      { call: { ballId: 1, pocketId: 'top-left' }, isBreakShot: false }
    );
    const delta = outcomes.find((o) => o.type === 'score-delta');
    assert.equal(delta?.delta, -1);
  });

  it('legal called pocket scores called + extras (6-12)', () => {
    const state = createInitialStraightPoolState({ pointsToWin: 25 });
    state.phase = 'play';
    state.straight.openingBreakPending = false;
    state.straight.requiresOpeningBreak = false;
    const outcomes = evaluateStraightPoolShot(
      state,
      physical({
        pocketed: [
          { id: 3, pocketId: 'top-right' },
          { id: 7, pocketId: 'bottom-left' }
        ],
        table: {
          cueBall: { x: 200, y: 150, visible: true },
          balls: [
            { id: 3, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'top-right', visible: false },
            { id: 7, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'bottom-left', visible: false },
            ...Array.from({ length: 13 }, (_, i) => ({
              id: [1, 2, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15][i],
              visible: true,
              pocketed: false,
              x: 400,
              y: 100 + i * 5
            }))
          ]
        }
      }),
      { call: { ballId: 3, pocketId: 'top-right' }, isBreakShot: false }
    );
    const delta = outcomes.find((o) => o.type === 'score-delta');
    assert.equal(delta?.delta, 2);
    assert.ok(outcomes.some((o) => o.type === 'continue-shooter'));
  });

  it('called safety spots pocketed balls and ends inning (6-11)', () => {
    const state = createInitialStraightPoolState({ pointsToWin: 25 });
    state.phase = 'play';
    state.straight.openingBreakPending = false;
    state.straight.requiresOpeningBreak = false;
    const outcomes = evaluateStraightPoolShot(
      state,
      physical({
        pocketed: [{ id: 4, pocketId: 'top-left' }],
        contactMade: true,
        railAfterContact: true
      }),
      { call: { ballId: null, pocketId: null }, safetyCalled: true, isBreakShot: false }
    );
    assert.ok(outcomes.some((o) => o.type === 'spot-balls'));
    assert.ok(outcomes.some((o) => o.type === 'switch-shooter'));
    assert.ok(!outcomes.some((o) => o.type === 'score-delta' && o.delta > 0));
  });

  it('third successive foul adds −15 and full rerack — not game loss (6-18)', () => {
    const state = createInitialStraightPoolState({ pointsToWin: 25 });
    state.phase = 'play';
    state.straight.openingBreakPending = false;
    state.straight.requiresOpeningBreak = false;
    state.consecutiveFouls = { 1: 2, 2: 0 };
    state.threeFoulWarned = { 1: true, 2: false };
    const outcomes = evaluateStraightPoolShot(
      state,
      physical({
        contactMade: false,
        firstBallHitId: null,
        objectCushionIds: [],
        railAfterContact: false,
        cueRailAfterContact: false
      }),
      { call: { ballId: 1, pocketId: 'top-left' }, isBreakShot: false }
    );
    const delta = outcomes.find((o) => o.type === 'score-delta');
    assert.equal(delta?.delta, -16);
    assert.ok(outcomes.some((o) => o.type === 'rerack' && o.reason === 'three-successive-fouls'));
    assert.ok(!outcomes.some((o) => o.type === 'game-loss'));
  });

  it('deliberate foul is −16 and does not reset successive count (6-17)', () => {
    const state = createInitialStraightPoolState({ pointsToWin: 25 });
    state.phase = 'play';
    state.straight.openingBreakPending = false;
    state.straight.requiresOpeningBreak = false;
    state.consecutiveFouls = { 1: 1, 2: 0 };
    const outcomes = evaluateStraightPoolShot(
      state,
      physical({}),
      { deliberateFoul: true, isBreakShot: false }
    );
    const delta = outcomes.find((o) => o.type === 'score-delta');
    assert.equal(delta?.delta, -16);
    assert.equal(
      outcomes.find((o) => o.type === 'request-decision')?.decision?.kind,
      DECISION_KINDS.DELIBERATE_FOUL_CHOICE
    );
    assert.ok(!outcomes.some((o) => o.type === 'patch-state' && o.patch?.consecutiveFouls));
  });
});

describe('Phase 7 — session integration', () => {
  it('boots straightpool session with pointsToWin and preserves scores across identity', () => {
    const session = boot(25);
    const snap = session.getSnapshot();
    assert.equal(snap.discipline, 'straightpool');
    assert.equal(snap.rules?.straight?.pointsToWin, 25);
    assert.equal(snap.rules?.scores?.[1], 0);
  });

  it('subsequent rack placement keeps a fifteenth and 14 racked balls', () => {
    const balls = createStraightPoolRack(() => 0.2).map((b) => ({
      ...b,
      pocketed: b.id !== 15,
      visible: b.id === 15
    }));
    // Only 15 remains live near kitchen; others pocketed.
    const fifteenth = balls.find((b) => b.id === 15);
    fifteenth.x = 200;
    fifteenth.y = 150;
    fifteenth.pocketed = false;
    fifteenth.visible = true;
    const table = {
      tableRackGeneration: 1,
      completeBallList: true,
      cueBall: { x: 120, y: 150, visible: true, vx: 0, vy: 0 },
      balls
    };
    const placed = applyStraightSubsequentRack({ table, random: () => 0.5 });
    assert.equal(placed.ok, true);
    const live = placed.table.balls.filter((b) => b.visible && !b.pocketed);
    assert.equal(live.length, 15);
  });

  it('short game can clinch on points without treating physical rack as match game', () => {
    const state = createInitialStraightPoolState({ pointsToWin: 2 });
    state.phase = 'play';
    state.straight.openingBreakPending = false;
    state.straight.requiresOpeningBreak = false;
    state.scores = { 1: 1, 2: 0 };
    const outcomes = evaluateStraightPoolShot(
      state,
      physical({
        pocketed: [{ id: 2, pocketId: 'top-left' }],
        table: {
          cueBall: { x: 200, y: 150, visible: true },
          balls: [
            { id: 2, pocketed: true, wasPocketedBeforeShot: false, pocketedPocket: 'top-left', visible: false },
            ...Array.from({ length: 14 }, (_, i) => ({
              id: i === 0 ? 1 : i + 2,
              visible: true,
              pocketed: false,
              x: 400,
              y: 80 + i * 8
            }))
          ]
        }
      }),
      { call: { ballId: 2, pocketId: 'top-left' }, isBreakShot: false }
    );
    assert.ok(outcomes.some((o) => o.type === 'rack-win' && o.winner === 1));
  });
});
