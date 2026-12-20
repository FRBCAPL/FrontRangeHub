/**
 * Play Pool — Correctness and Multiplayer Hardening, second pass.
 * M4: final calls are checked against the discipline and the balls on the table.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createGameSession, createCommandEnvelope, COMMAND_TYPES } from '../../session/index.js';
import { validateCall } from '../../session/calledShot.js';

let seq = 0;
function cmd(type, session, payload = {}) {
  seq += 1;
  return createCommandEnvelope({
    commandId: `ctx_call_${seq}`,
    type,
    expectedStateVersion: session.getSnapshot().stateVersion,
    payload
  });
}
const host = { actorId: 'host', allowSystem: true, adapter: 'test' };

function boot(discipline) {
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
  return session.dispatch(cmd(COMMAND_TYPES.SUBMIT_SHOT_INTENT, session, {
    angle: 0, power: 0.4, english: 0, englishDirection: 90, ...extra
  }), shooter(session));
}

describe('M4 contextual called-shot validation', () => {
  it('rejects a Ten Ball call for a ball outside the Ten Ball rack', () => {
    const session = boot('tenball');
    const result = submit(session, { call: { ballId: 15, pocketId: 'top-right' } });
    assert.equal(result.ok, false);
    assert.ok(result.errors.includes('call-ball-outside-discipline'));
  });

  it('rejects a Nine Ball call for ball 10', () => {
    const session = boot('nineball');
    const result = session.dispatch(cmd(COMMAND_TYPES.SET_CALL, session, { ballId: 10, pocketId: 'top-left' }), shooter(session));
    assert.equal(result.ok, false);
    assert.ok(result.errors.includes('call-ball-outside-discipline'));
  });

  it('allows an Eight Ball call for ball 15', () => {
    const session = boot('eightball');
    const result = session.dispatch(cmd(COMMAND_TYPES.SET_CALL, session, { ballId: 15, pocketId: 'bottom-right' }), shooter(session));
    assert.equal(result.ok, true, JSON.stringify(result));
  });

  it('allows a partial selection while the player is choosing, and rejects it on the final shot', () => {
    const session = boot('tenball');
    const partial = session.dispatch(cmd(COMMAND_TYPES.SET_CALL, session, { ballId: 3, pocketId: null }), shooter(session));
    assert.equal(partial.ok, true, JSON.stringify(partial));
    const finalPartial = submit(session, { call: { ballId: 3, pocketId: null } });
    assert.equal(finalPartial.ok, false);
    assert.ok(finalPartial.errors.includes('incomplete-call'));
  });

  it('treats an empty call object as omitted instead of clearing the committed call', () => {
    const session = boot('tenball');
    assert.equal(session.dispatch(cmd(COMMAND_TYPES.SET_CALL, session, { ballId: 4, pocketId: 'top-left' }), shooter(session)).ok, true);
    assert.equal(validateCall({}).present, false);
    assert.equal(submit(session, { call: {} }).ok, true);
    assert.deepEqual(session.getSnapshot().rules.call, { ballId: 4, pocketId: 'top-left' });
  });

  it('does not require a call when the submission omits one', () => {
    const session = boot('nineball');
    const result = submit(session);
    assert.equal(result.ok, true, JSON.stringify(result));
  });

  it('keeps safety declarations independent of called-shot information', () => {
    const session = boot('straightpool');
    const result = submit(session, { safetyCalled: true });
    assert.equal(result.ok, true, JSON.stringify(result));
  });
});
