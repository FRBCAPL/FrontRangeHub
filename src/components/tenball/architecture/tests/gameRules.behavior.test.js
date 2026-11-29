/**
 * Behavior regression — live getGameRules + rack invariants (Node ESM).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GAME_EIGHT,
  GAME_NINE,
  GAME_ONE_POCKET,
  GAME_TEN,
  getGameRules,
  createTenBallRack,
  createNineBallRack,
  createEightBallRack
} from '../../gameRules.js';

describe('gameRules behavior — live discipline flags', () => {
  it('10-Ball: call shot, push-out, three-foul, money 10', () => {
    const r = getGameRules(GAME_TEN);
    assert.equal(r.moneyBall, 10);
    assert.equal(r.callShot, true);
    assert.equal(r.pushOut, true);
    assert.equal(r.threeFoulRule, true);
    assert.equal(r.winOnBreak, false);
    assert.equal(r.groups, false);
  });

  it('9-Ball: no call, push-out, win on break, money 9', () => {
    const r = getGameRules(GAME_NINE);
    assert.equal(r.moneyBall, 9);
    assert.equal(r.callShot, false);
    assert.equal(r.pushOut, true);
    assert.equal(r.winOnBreak, true);
    assert.equal(r.threeFoulRule, true);
  });

  it('8-Ball: call, groups, no push-out, no three-foul', () => {
    const r = getGameRules(GAME_EIGHT);
    assert.equal(r.moneyBall, 8);
    assert.equal(r.callShot, true);
    assert.equal(r.pushOut, false);
    assert.equal(r.groups, true);
    assert.equal(r.threeFoulRule, false);
  });

  it('One Pocket: no call, no push-out, three-foul, race 8', () => {
    const r = getGameRules(GAME_ONE_POCKET);
    assert.equal(r.onePocket, true);
    assert.equal(r.callShot, false);
    assert.equal(r.pushOut, false);
    assert.equal(r.threeFoulRule, true);
    assert.equal(r.raceToBalls, 8);
  });
});

describe('gameRules behavior — rack invariants (ids present)', () => {
  it('10-ball rack has ids 1–10 once each', () => {
    const balls = createTenBallRack();
    const ids = balls.map((b) => b.id).sort((a, b) => a - b);
    assert.deepEqual(ids, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('9-ball rack has ids 1–9 once each', () => {
    const ids = createNineBallRack().map((b) => b.id).sort((a, b) => a - b);
    assert.deepEqual(ids, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('8-ball rack has ids 1–15 once each', () => {
    const ids = createEightBallRack().map((b) => b.id).sort((a, b) => a - b);
    assert.deepEqual(ids, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  });
});
