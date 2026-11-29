/**
 * Behavior regression — discipline flags.
 *
 * NOTE: Full `gameRules.js` cannot be imported under Node ESM today because it
 * uses extensionless `from './constants'` (Vite resolves; Node does not).
 * Rack create* tests are deferred until that one-line import fix is approved
 * (see PHASE1_REPORT.md / testing limitations). Flags below mirror shipping
 * `getGameRules` return values as of Phase 1 checkpoint — keep in sync manually
 * until import is fixed.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

/** Snapshot of getGameRules() flags — update if gameRules.js changes. */
const RULES = {
  tenball: {
    moneyBall: 10, callShot: true, pushOut: true, threeFoulRule: true,
    winOnBreak: false, groups: false, onePocket: false
  },
  nineball: {
    moneyBall: 9, callShot: false, pushOut: true, threeFoulRule: true,
    winOnBreak: true, groups: false, onePocket: false
  },
  eightball: {
    moneyBall: 8, callShot: true, pushOut: false, threeFoulRule: false,
    winOnBreak: false, groups: true, onePocket: false
  },
  onepocket: {
    moneyBall: null, callShot: false, pushOut: false, threeFoulRule: true,
    winOnBreak: false, groups: false, onePocket: true, raceToBalls: 8
  }
};

describe('gameRules behavior — discipline flags (mirrored snapshot)', () => {
  it('10-Ball flags', () => {
    const r = RULES.tenball;
    assert.equal(r.moneyBall, 10);
    assert.equal(r.callShot, true);
    assert.equal(r.pushOut, true);
    assert.equal(r.threeFoulRule, true);
  });

  it('9-Ball flags', () => {
    const r = RULES.nineball;
    assert.equal(r.callShot, false);
    assert.equal(r.winOnBreak, true);
    assert.equal(r.pushOut, true);
  });

  it('8-Ball flags', () => {
    const r = RULES.eightball;
    assert.equal(r.groups, true);
    assert.equal(r.pushOut, false);
    assert.equal(r.threeFoulRule, false);
  });

  it('One Pocket flags', () => {
    const r = RULES.onepocket;
    assert.equal(r.onePocket, true);
    assert.equal(r.raceToBalls, 8);
    assert.equal(r.pushOut, false);
  });
});
