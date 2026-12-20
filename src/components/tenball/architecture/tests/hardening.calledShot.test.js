/**
 * Play Pool — Correctness and Multiplayer Hardening.
 * M4: committed called shots survive shot submissions that omit call information.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGameSession,
  createCommandEnvelope,
  COMMAND_TYPES
} from '../../session/index.js';
import { attachTestHarness } from '../../session/testHarness.js';

let seq = 0;
function cmd(type, session, payload = {}) {
  seq += 1;
  return createCommandEnvelope({
    commandId: `call_${seq}`,
    type,
    expectedStateVersion: session.getSnapshot().stateVersion,
    payload
  });
}

const host = { actorId: 'host', allowSystem: true, adapter: 'test' };

function boot(discipline = 'tenball') {
  const session = createGameSession({
    discipline,
    matchFormat: { type: 'single' },
    players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
  });
  assert.equal(session.dispatch(cmd(COMMAND_TYPES.START_MATCH, session, { matchFormat: { type: 'single' } }), host).ok, true);
  return session;
}

function shooter(session) {
  return { actorId: session.getSnapshot().rules.shooter === 2 ? 'p2' : 'p1', adapter: 'local' };
}

function submit(session, extra = {}) {
  return session.dispatch(
    cmd(COMMAND_TYPES.SUBMIT_SHOT_INTENT, session, {
      angle: 0,
      power: 0.4,
      english: 0,
      englishDirection: 90,
      ...extra
    }),
    shooter(session)
  );
}

function setCall(session, ballId, pocketId) {
  return session.dispatch(cmd(COMMAND_TYPES.SET_CALL, session, { ballId, pocketId }), shooter(session));
}

describe('M4 committed called shots', () => {
  it('keeps a committed call when the shot submission omits call information', () => {
    const session = boot();
    assert.equal(setCall(session, 10, 'top-right').ok, true);
    const result = submit(session);
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.deepEqual(session.getSnapshot().rules.call, { ballId: 10, pocketId: 'top-right' });
    assert.deepEqual(result.snapshot.rules.call, { ballId: 10, pocketId: 'top-right' });
  });

  it('clears a committed call when the submission explicitly clears it', () => {
    const session = boot();
    assert.equal(setCall(session, 10, 'top-right').ok, true);
    assert.equal(submit(session, { call: null }).ok, true);
    assert.deepEqual(session.getSnapshot().rules.call, { ballId: null, pocketId: null });

    const again = boot();
    assert.equal(setCall(again, 3, 'bottom-left').ok, true);
    assert.equal(submit(again, { call: { ballId: null, pocketId: null } }).ok, true);
    assert.deepEqual(again.getSnapshot().rules.call, { ballId: null, pocketId: null });
  });

  it('accepts a call supplied with the shot submission', () => {
    const session = boot();
    assert.equal(setCall(session, 2, 'top-left').ok, true);
    assert.equal(submit(session, { call: { ballId: 10, pocketId: 'bottom-right' } }).ok, true);
    assert.deepEqual(session.getSnapshot().rules.call, { ballId: 10, pocketId: 'bottom-right' });
  });

  it('rejects invalid call information without changing the committed call', () => {
    const session = boot();
    assert.equal(setCall(session, 10, 'top-right').ok, true);
    const badBall = submit(session, { call: { ballId: 99, pocketId: 'top-right' } });
    assert.equal(badBall.ok, false);
    assert.ok(badBall.errors.includes('invalid-call-ball'));
    const badPocket = submit(session, { call: { ballId: 10, pocketId: 'middle-of-table' } });
    assert.equal(badPocket.ok, false);
    assert.ok(badPocket.errors.includes('invalid-call-pocket'));
    const badShape = submit(session, { call: '10 in top-right' });
    assert.equal(badShape.ok, false);
    const badSet = setCall(session, 'ten', 'top-right');
    assert.equal(badSet.ok, false);
    assert.deepEqual(session.getSnapshot().rules.call, { ballId: 10, pocketId: 'top-right' });
  });

  it('uses the preserved call when a Ten Ball money-ball shot is settled', () => {
    const session = boot('tenball');
    const harness = attachTestHarness(session);
    const opening = session.getSnapshot().table.balls.map((b) => ({ ...b, pocketed: false, wasPocketedBeforeShot: false, visible: true }));
    assert.equal(harness.injectPhysicalAndSettle({
      physical: {
        contactMade: true,
        firstBallHitId: 1,
        railAfterContact: true,
        objectCushionIds: [1],
        pocketed: [],
        table: { cueBall: { visible: true }, balls: opening }
      },
      ctx: { isBreakShot: true }
    }).ok, true);

    assert.equal(setCall(session, 10, 'top-right').ok, true);
    assert.equal(submit(session).ok, true);
    const intentCall = session.getSnapshot().rules.call;
    assert.deepEqual(intentCall, { ballId: 10, pocketId: 'top-right' });

    const balls = opening.map((b) => ({
      ...b,
      pocketed: true,
      wasPocketedBeforeShot: b.id !== 10,
      visible: false,
      pocketedPocket: b.id === 10 ? 'top-right' : null
    }));
    const settled = harness.injectPhysicalAndSettle({
      physical: {
        contactMade: true,
        firstBallHitId: 10,
        railAfterContact: true,
        objectCushionIds: [10],
        pocketed: [{ id: 10, pocketId: 'top-right' }],
        table: { cueBall: { visible: true }, balls }
      },
      ctx: { isBreakShot: false, lowestIdAtStrokeStart: 10, call: intentCall }
    });
    assert.equal(settled.ok, true, JSON.stringify(settled.errors));
    assert.ok((settled.outcomes || []).some((o) => o.type === 'rack-win'), JSON.stringify(settled.outcomes));
  });

  it('does not carry a settled call into the next shot', () => {
    const session = boot('tenball');
    const harness = attachTestHarness(session);
    assert.equal(setCall(session, 1, 'top-left').ok, true);
    const balls = session.getSnapshot().table.balls.map((b) => ({ ...b }));
    assert.equal(harness.injectPhysicalAndSettle({
      physical: {
        contactMade: true,
        firstBallHitId: 1,
        railAfterContact: true,
        objectCushionIds: [1, 2, 3, 4],
        pocketed: [],
        table: { cueBall: { visible: true }, balls }
      },
      ctx: { isBreakShot: true }
    }).ok, true);
    assert.deepEqual(session.getSnapshot().rules.call || { ballId: null, pocketId: null }, { ballId: null, pocketId: null });
  });
});
