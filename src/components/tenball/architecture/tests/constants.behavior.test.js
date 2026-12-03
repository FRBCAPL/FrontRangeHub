import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FRICTION,
  SETTLE_FRICTION,
  SETTLE_SPEED,
  SETTLE_BLEND_FLOOR,
  feltDrag,
  englishFromControl,
  applyRailEnglish,
  applyHitEnglish,
  HIT_SIDE_THROW,
  HIT_SIDE_KEEP,
  HIT_FOLLOW_KEEP,
  RAIL_ENGLISH_KICK,
  RAIL_FOLLOW_GRIP,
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

  it('englishFromControl maps right tip to positive side', () => {
    const right = englishFromControl(1, 0);
    assert.ok(right.side > 0.99);
    assert.ok(Math.abs(right.follow) < 1e-9);
  });

  it('applyRailEnglish: right english on top rail increases vx (opens to the right)', () => {
    assert.ok(RAIL_ENGLISH_KICK >= 0.45, `rail kick too weak: ${RAIL_ENGLISH_KICK}`);
    const ball = { vx: 8, vy: 12, spinSide: 1, spinFollow: 0 };
    applyRailEnglish(ball, 'y', -14);
    assert.ok(ball.vx > 8, `expected vx > 8, got ${ball.vx}`);
  });

  it('applyRailEnglish: draw increases rebound speed off the rail', () => {
    assert.ok(RAIL_FOLLOW_GRIP >= 0.18);
    const plain = { vx: 8, vy: -10, spinSide: 0, spinFollow: 0 };
    const draw = { vx: 8, vy: -10, spinSide: 0, spinFollow: -1 };
    // Incoming toward top rail (negative y); bounce sets +vy then grip scales it.
    plain.vy = Math.abs(plain.vy);
    draw.vy = Math.abs(draw.vy);
    applyRailEnglish(plain, 'y', -10);
    applyRailEnglish(draw, 'y', -10);
    assert.ok(draw.vy > plain.vy, `draw should carry more: draw=${draw.vy} plain=${plain.vy}`);
  });

  it('applyHitEnglish: side throw is minimal; most side remains for a later rail', () => {
    assert.ok(HIT_SIDE_THROW <= 0.06);
    assert.ok(HIT_SIDE_KEEP >= 0.85);
    const cue = { vx: 2, vy: -2, spinSide: 1, spinFollow: 0 };
    const obj = { vx: 10, vy: 0 };
    applyHitEnglish(cue, obj, 12, 0);
    assert.ok(Math.abs(obj.vy) < 1.0, `side throw too large: ${obj.vy}`);
    assert.ok(cue.spinSide >= 0.85, `side should remain for rail, got ${cue.spinSide}`);
  });

  it('applyHitEnglish: follow pushes cue along pre-hit direction; draw pulls back', () => {
    assert.ok(HIT_FOLLOW_KEEP >= 0.4 && HIT_FOLLOW_KEEP <= 0.7);
    const followCue = { vx: 1, vy: 0, spinSide: 0, spinFollow: 1 };
    const drawCue = { vx: 1, vy: 0, spinSide: 0, spinFollow: -1 };
    const dummy = { vx: 0, vy: 0 };
    applyHitEnglish(followCue, { ...dummy }, 10, 0);
    applyHitEnglish(drawCue, { ...dummy }, 10, 0);
    assert.ok(followCue.vx > 1);
    assert.ok(drawCue.vx < 1);
    // Residual follow/draw must remain for a later cushion.
    assert.ok(followCue.spinFollow > 0.4, `expected residual follow, got ${followCue.spinFollow}`);
    assert.ok(drawCue.spinFollow < -0.4, `expected residual draw, got ${drawCue.spinFollow}`);
  });

  it('documents current strike policy constants co-located with physics', () => {
    // Behavior inventory: these are NOT intrinsic physics; Phase 2+ should relocate.
    assert.equal(SHOT_ANGLE_JITTER, 0.02);
    assert.equal(SHOT_POWER_JITTER, 0.05);
    assert.equal(MAX_SHOT_SPEED, 46);
  });
});
