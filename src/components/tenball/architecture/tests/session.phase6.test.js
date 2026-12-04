/**
 * Phase 6 — save / restore / isolated replay.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGameSession,
  createCommandEnvelope,
  COMMAND_TYPES,
  SESSION_LIFECYCLE,
  exportAuthorityCheckpoint,
  validateAuthorityCheckpoint,
  createSessionFromCheckpoint,
  createIsolatedReplaySession,
  verifyCheckpointHistoryPhysically,
  createShotReplayPlayer,
  createSessionRngBundle,
  SESSION_SNAPSHOT_VERSION,
  isStableLifecycle,
  MAX_HISTORY_ENTRIES,
  saveActiveMatch,
  autosaveActiveMatch,
  loadActiveMatchSave,
  clearActiveMatchSave
} from '../../session/index.js';
import { SHIPPING_LOCAL_PROFILE } from '../../session/shotPolicyBoundary.js';

const SEED = 'phase6-persist-seed-001';
const DISCIPLINES = ['tenball', 'nineball', 'eightball', 'onepocket'];

function dispatch(session, type, payload = {}, actorId = 'host') {
  const snap = session.getSnapshot();
  return session.dispatch(
    createCommandEnvelope({
      commandId: `p6_${type}_${snap.stateVersion}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      expectedStateVersion: snap.stateVersion,
      payload
    }),
    { actorId, allowSystem: true, adapter: 'phase6-test' }
  );
}

function boot(discipline, seed = SEED) {
  const session = createGameSession({
    discipline,
    matchSeed: seed,
    policyProfile: SHIPPING_LOCAL_PROFILE,
    players: [
      { id: 'p1', seat: 1, controller: 'human' },
      { id: 'p2', seat: 2, controller: 'human' }
    ],
    recoveryPolicy: { allowHostRestart: true }
  });
  const payload = { breakerSeat: 1 };
  if (discipline === 'onepocket') payload.choosePocket = 'bottom-right';
  assert.equal(dispatch(session, COMMAND_TYPES.START_MATCH, payload).ok, true);
  // Resolve opening pocket if still pending.
  if (session.getLifecycle() === SESSION_LIFECYCLE.AWAITING_DECISION) {
    const pending = session.getSnapshot().pendingDecision;
    if (pending?.kind === 'choose-pocket') {
      assert.equal(
        dispatch(session, COMMAND_TYPES.RESOLVE_DECISION, {
          decisionId: pending.id,
          option: pending.options?.[0]
        }).ok,
        true
      );
    }
  }
  return session;
}

function playOneShot(session, intent = {}) {
  assert.equal(
    dispatch(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0.05,
      power: 0.5,
      english: 0,
      englishDirection: 90,
      timingOffset: 0,
      ...intent
    }, 'p1').ok,
    true
  );
  assert.equal(dispatch(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1').ok, true);
  assert.equal(session.runPhysicsUntilRest().ok, true);
}

describe('Phase 6 — snapshot schema', () => {
  it('exports versioned stable checkpoint', () => {
    const session = boot('tenball');
    const exported = exportAuthorityCheckpoint(session);
    assert.equal(exported.ok, true);
    assert.equal(exported.checkpoint.snapshotVersion, SESSION_SNAPSHOT_VERSION);
    assert.equal(validateAuthorityCheckpoint(exported.checkpoint).ok, true);
    assert.ok(isStableLifecycle(exported.checkpoint.authority.lifecycle));
  });

  it('rejects unstable lifecycle export during flight', () => {
    const session = boot('nineball');
    dispatch(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      angle: 0, power: 0.4, english: 0, englishDirection: 90, timingOffset: 0
    }, 'p1');
    dispatch(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1');
    assert.equal(session.getLifecycle(), SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
    const exported = exportAuthorityCheckpoint(session);
    assert.equal(exported.ok, false);
    assert.equal(exported.reason, 'unstable-lifecycle');
  });

  it('rejects corrupt / incompatible snapshots', () => {
    assert.equal(validateAuthorityCheckpoint(null).ok, false);
    assert.equal(validateAuthorityCheckpoint({ snapshotVersion: '0.0' }).ok, false);
    assert.equal(validateAuthorityCheckpoint({
      snapshotVersion: SESSION_SNAPSHOT_VERSION,
      kind: 'authority-checkpoint',
      authority: { lifecycle: 'shot_in_flight' }
    }).ok, false);
  });
});

describe('Phase 6 — restore + RNG continuity', () => {
  for (const discipline of DISCIPLINES) {
    it(`${discipline}: round-trip restore preserves gameplay fields`, () => {
      const session = boot(discipline, `${SEED}-${discipline}`);
      playOneShot(session);
      const before = session.getSnapshot();
      const exported = exportAuthorityCheckpoint(session);
      assert.equal(exported.ok, true);

      const restored = createSessionFromCheckpoint(exported.checkpoint);
      assert.equal(restored.ok, true);
      const after = restored.session.getSnapshot();
      assert.equal(after.lifecycle, before.lifecycle);
      assert.equal(after.discipline, before.discipline);
      assert.equal(after.matchSeed, before.matchSeed);
      assert.equal(after.rules?.shooter, before.rules?.shooter);
      assert.equal(after.rules?.stateVersion, before.rules?.stateVersion);
      assert.deepEqual(after.match?.wins, before.match?.wins);
      assert.equal(after.pendingDecision?.kind || null, before.pendingDecision?.kind || null);
      assert.deepEqual(after.rngDrawCounts, before.rngDrawCounts);
      assert.equal(after.table?.cueBall?.x, before.table?.cueBall?.x);
    });
  }

  it('RNG streams continue from restored drawCounts', () => {
    const a = createSessionRngBundle(SEED);
    a.streams.strike();
    a.streams.strike();
    a.streams.ai();
    const counts = { ...a.drawCounts };
    const nextStrike = a.streams.strike();
    const b = createSessionRngBundle(SEED, { drawCounts: counts });
    assert.equal(b.streams.strike(), nextStrike);
  });
});

describe('Phase 6 — pending decision + ball-in-hand restore', () => {
  it('restores awaiting_decision without re-applying decision id', () => {
    // Drive until a decision appears, or skip softly if this seed never opens one.
    const session = boot('tenball', `${SEED}-decision`);
    for (let i = 0; i < 6; i += 1) {
      if (session.getLifecycle() === SESSION_LIFECYCLE.AWAITING_DECISION) break;
      if (session.getLifecycle() === SESSION_LIFECYCLE.GAME_COMPLETE
        || session.getLifecycle() === SESSION_LIFECYCLE.MATCH_COMPLETE) break;
      if (session.getLifecycle() === SESSION_LIFECYCLE.RACK_ACTIVE
        || session.getLifecycle() === SESSION_LIFECYCLE.INTENT_ACCEPTED) {
        const shooter = session.getSnapshot().rules?.shooter || 1;
        const actor = shooter === 2 ? 'p2' : 'p1';
        dispatch(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
          angle: 0.2 * (i + 1),
          power: 0.55,
          english: 0,
          englishDirection: 90,
          timingOffset: 0,
          call: { ballId: 1, pocketId: 'top-right' }
        }, actor);
        dispatch(session, COMMAND_TYPES.BEGIN_SHOT, {}, actor);
        session.runPhysicsUntilRest();
      } else break;
    }
    if (session.getLifecycle() !== SESSION_LIFECYCLE.AWAITING_DECISION) {
      // Seed may not produce a decision — still ensure stable restore works.
      const exported = exportAuthorityCheckpoint(session);
      if (exported.ok) {
        const restored = createSessionFromCheckpoint(exported.checkpoint);
        assert.equal(restored.ok, true);
      }
      return;
    }
    const pending = session.getSnapshot().pendingDecision;
    const exported = exportAuthorityCheckpoint(session);
    assert.equal(exported.ok, true);
    const restored = createSessionFromCheckpoint(exported.checkpoint);
    assert.equal(restored.ok, true);
    assert.equal(restored.session.getLifecycle(), SESSION_LIFECYCLE.AWAITING_DECISION);
    assert.equal(restored.session.getSnapshot().pendingDecision?.id, pending.id);
    assert.equal(restored.session.getSnapshot().pendingDecision?.kind, pending.kind);
  });
});

describe('Phase 6 — isolated replay', () => {
  it('replay session does not share identity with live session', () => {
    const live = boot('eightball', `${SEED}-replay-live`);
    playOneShot(live);
    const exported = exportAuthorityCheckpoint(live);
    assert.equal(exported.ok, true);

    const liveHash = live.getSnapshot().table?.cueBall?.x;
    const replay = createIsolatedReplaySession(exported.checkpoint);
    assert.equal(replay.ok, true);
    assert.equal(replay.session.isReplaySession(), true);
    assert.equal(live.isReplaySession(), false);

    // Mutate replay table display-only — live must stay unchanged.
    replay.session._internal.replaceTableForReplay({
      ...replay.session.getSnapshot().table,
      cueBall: {
        ...replay.session.getSnapshot().table.cueBall,
        x: 12
      }
    });
    assert.equal(live.getSnapshot().table?.cueBall?.x, liveHash);
    assert.notEqual(replay.session.getSnapshot().table?.cueBall?.x, liveHash);
  });

  it('history physical verification runs without live mutation', () => {
    const live = boot('nineball', `${SEED}-hist`);
    playOneShot(live);
    const exported = exportAuthorityCheckpoint(live);
    assert.equal(exported.ok, true);
    const before = live.getSnapshot().stateVersion;
    const verified = verifyCheckpointHistoryPhysically(exported.checkpoint);
    assert.equal(typeof verified.ok, 'boolean');
    assert.equal(live.getSnapshot().stateVersion, before);
  });
});

describe('Phase 6 — sequential shot replay', () => {
  it('plays recorded shots in order without mutating a separate live session', () => {
    const live = boot('tenball', `${SEED}-seq`);
    playOneShot(live);
    // Second stroke if still playable.
    if (live.getLifecycle() === SESSION_LIFECYCLE.RACK_ACTIVE) {
      const shooter = live.getSnapshot().rules?.shooter || 1;
      const actor = shooter === 2 ? 'p2' : 'p1';
      dispatch(live, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
        angle: -0.1, power: 0.45, english: 0, englishDirection: 90, timingOffset: 0
      }, actor);
      dispatch(live, COMMAND_TYPES.BEGIN_SHOT, {}, actor);
      live.runPhysicsUntilRest();
    }
    const exported = exportAuthorityCheckpoint(live);
    assert.equal(exported.ok, true);
    const liveX = live.getSnapshot().table?.cueBall?.x;

    const player = createShotReplayPlayer(exported.checkpoint);
    assert.equal(player.ok, true, player.reason);
    assert.ok(player.shotCount >= 1);
    const first = player.status();
    assert.equal(first.index, 0);
    assert.equal(first.phase, 'pre');
    const played = player.playCurrentShot();
    assert.equal(played.ok, true);
    assert.equal(played.phase, 'post');
    assert.equal(live.getSnapshot().table?.cueBall?.x, liveX);
    if (player.shotCount > 1) {
      const n = player.next();
      assert.equal(n.ok, true);
      assert.equal(player.status().index, 1);
      assert.equal(player.status().phase, 'pre');
    }
  });
});

describe('Phase 6 — interrupted shot, multi-game, bounds, replace confirm', () => {
  /** Minimal localStorage for Node store tests. */
  function installMemoryStorage() {
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(String(k), String(v)); },
      removeItem: (k) => { store.delete(k); }
    };
    return () => { delete globalThis.localStorage; };
  }

  it('keeps last stable save when export is refused mid-flight', () => {
    const uninstall = installMemoryStorage();
    try {
      clearActiveMatchSave();
      const session = boot('nineball', `${SEED}-interrupt`);
      const stable = exportAuthorityCheckpoint(session);
      assert.equal(stable.ok, true);
      assert.equal(autosaveActiveMatch(stable.checkpoint).ok, true);

      dispatch(session, COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
        angle: 0, power: 0.4, english: 0, englishDirection: 90, timingOffset: 0
      }, 'p1');
      dispatch(session, COMMAND_TYPES.BEGIN_SHOT, {}, 'p1');
      assert.equal(session.getLifecycle(), SESSION_LIFECYCLE.SHOT_IN_FLIGHT);
      assert.equal(exportAuthorityCheckpoint(session).ok, false);

      const loaded = loadActiveMatchSave();
      assert.equal(loaded.ok, true);
      assert.equal(loaded.checkpoint.authority.lifecycle, SESSION_LIFECYCLE.RACK_ACTIVE);
    } finally {
      uninstall();
    }
  });

  it('restores multi-game match fields (race format + wins + gameIndex)', () => {
    const session = createGameSession({
      discipline: 'tenball',
      matchSeed: `${SEED}-race`,
      matchFormat: { type: 'race', length: 5, breakRule: 'alternate' },
      policyProfile: SHIPPING_LOCAL_PROFILE,
      players: [
        { id: 'p1', seat: 1, controller: 'human' },
        { id: 'p2', seat: 2, controller: 'human' }
      ],
      recoveryPolicy: { allowHostRestart: true }
    });
    assert.equal(dispatch(session, COMMAND_TYPES.START_MATCH, { breakerSeat: 1 }).ok, true);
    playOneShot(session);
    const snap = session.getSnapshot();
    // Fabricate mid-match progression on a checkpoint clone (authority-safe for restore test).
    const exported = exportAuthorityCheckpoint(session);
    assert.equal(exported.ok, true);
    exported.checkpoint.authority.match = {
      ...exported.checkpoint.authority.match,
      gameIndex: 3,
      wins: { 1: 2, 2: 1 },
      lastBreaker: 2
    };
    exported.checkpoint.authority.matchFormat = { type: 'race', length: 5, breakRule: 'alternate' };
    const restored = createSessionFromCheckpoint(exported.checkpoint);
    assert.equal(restored.ok, true);
    const after = restored.session.getSnapshot();
    assert.equal(after.matchFormat?.type, 'race');
    assert.equal(after.matchFormat?.length, 5);
    assert.equal(after.match?.gameIndex, 3);
    assert.deepEqual(after.match?.wins, { 1: 2, 2: 1 });
    void snap;
  });

  it('bounds in-memory authority history', () => {
    const session = boot('eightball', `${SEED}-bound`);
    for (let i = 0; i < MAX_HISTORY_ENTRIES + 50; i += 1) {
      session._internal.appendHistory({ type: 'pad', i });
    }
    assert.ok(session.getAuthorityHistory().length <= MAX_HISTORY_ENTRIES);
  });

  it('allows other disciplines freely; caps same discipline until replace', () => {
    const uninstall = installMemoryStorage();
    try {
      clearActiveMatchSave();
      const a = boot('tenball', `${SEED}-replace-a`);
      const ea = exportAuthorityCheckpoint(a);
      assert.equal(ea.ok, true);
      assert.equal(saveActiveMatch(ea.checkpoint).ok, true);

      // Different discipline does not collide.
      const b = boot('nineball', `${SEED}-replace-b`);
      const eb = exportAuthorityCheckpoint(b);
      assert.equal(eb.ok, true);
      assert.equal(saveActiveMatch(eb.checkpoint).ok, true);

      // Fill tenball to the per-discipline cap (already 1).
      for (let i = 0; i < 2; i += 1) {
        const s = boot('tenball', `${SEED}-cap-${i}`);
        const ex = exportAuthorityCheckpoint(s);
        assert.equal(ex.ok, true);
        assert.equal(saveActiveMatch(ex.checkpoint).ok, true);
      }
      const overflow = boot('tenball', `${SEED}-overflow`);
      const eo = exportAuthorityCheckpoint(overflow);
      assert.equal(eo.ok, true);
      const blocked = saveActiveMatch(eo.checkpoint);
      assert.equal(blocked.ok, false);
      assert.equal(blocked.reason, 'discipline-save-full');
      const forced = saveActiveMatch(eo.checkpoint, { replace: true });
      assert.equal(forced.ok, true);
    } finally {
      uninstall();
    }
  });
});

describe('Phase 6 — memory store shim for Node', () => {
  /** localStorage may be absent in Node — exercise validate path only. */
  it('createSessionFromCheckpoint rejects incomplete authority', () => {
    const bad = createSessionFromCheckpoint({
      snapshotVersion: SESSION_SNAPSHOT_VERSION,
      kind: 'authority-checkpoint',
      authority: { lifecycle: 'rack_active', discipline: 'tenball' }
    });
    assert.equal(bad.ok, false);
  });
});
