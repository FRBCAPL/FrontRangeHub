import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FRICTION,
  SETTLE_FRICTION,
  SETTLE_SPEED,
  SETTLE_BLEND_FLOOR,
  feltDrag,
  englishFromControl,
  SHOT_ANGLE_JITTER,
  SHOT_POWER_JITTER,
  MAX_SHOT_SPEED
} from '../../constants.js';

describe('constants behavior — physics helpers', () => {
  it('feltDrag blends settle friction under threshold (no hard brake cliff)', () => {
    assert.equal(feltDrag(SETTLE_BLEND_FLOOR), SETTLE_FRICTION);
    assert.equal(feltDrag(SETTLE_SPEED + 1), FRICTION);
    const mid = feltDrag((SETTLE_SPEED + SETTLE_BLEND_FLOOR) / 2);
    assert.ok(mid > SETTLE_FRICTION && mid < FRICTION);
  });

  it('englishFromControl maps up to follow (negative sin of 90°)', () => {
    const up = englishFromControl(1, 90);
    assert.ok(Math.abs(up.follow - (-1)) < 1e-9);
    assert.ok(Math.abs(up.side) < 1e-9);
  });

  it('documents current strike policy constants co-located with physics', () => {
    // Behavior inventory: these are NOT intrinsic physics; Phase 2+ should relocate.
    assert.equal(SHOT_ANGLE_JITTER, 0.02);
    assert.equal(SHOT_POWER_JITTER, 0.05);
    assert.equal(MAX_SHOT_SPEED, 46);
  });
});
