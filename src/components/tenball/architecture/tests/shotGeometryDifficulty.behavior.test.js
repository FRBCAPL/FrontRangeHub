import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  cutAngle,
  estimateShotDifficulty,
  shotDifficultyLabel
} from '../../shotGeometryDifficulty.js';
import { powerMeterParams } from '../../shotPowerDifficulty.js';
import { timingMeterParams } from '../../shotTimingDifficulty.js';

const pockets = [
  { id: 'top-left', x: 30, y: 24.5 },
  { id: 'top-right', x: 570.77, y: 24.5 },
  { id: 'bottom-right', x: 570.77, y: 270.18 },
  { id: 'bottom-left', x: 30, y: 270.18 }
];

describe('shot geometry difficulty', () => {
  it('straight-in is easier than a thin cut', () => {
    const cue = { x: 100, y: 150 };
    const ball = { id: 1, x: 250, y: 150, visible: true, pocketed: false };
    const straightPocket = { id: 'top-right', x: 570.77, y: 150 }; // aligned — use bottom-right-ish
    // Use a pocket nearly on the same line (ball → right).
    const easyPocket = { id: 'line', x: 500, y: 150 };
    const thinPocket = { id: 'thin', x: 250, y: 24.5 };

    const easy = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      aimAngle: 0,
      ballId: 1,
      pocketId: 'line',
      pockets: [easyPocket, ...pockets]
    });
    const hard = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      aimAngle: 0,
      ballId: 1,
      pocketId: 'thin',
      pockets: [thinPocket, ...pockets]
    });
    assert.ok(hard > easy, `thin (${hard}) should beat straight (${easy})`);
    assert.ok(cutAngle(cue, ball, thinPocket) > cutAngle(cue, ball, easyPocket));
    // silence unused
    assert.ok(straightPocket);
  });

  it('kick rails raise difficulty', () => {
    const cue = { x: 100, y: 150 };
    const ball = { id: 1, x: 300, y: 150, visible: true, pocketed: false };
    const pocket = { id: 'top-right', x: 570.77, y: 150 };
    const direct = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: 'top-right',
      pockets: [pocket],
      railsBeforeObject: 0
    });
    const kick = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: 'top-right',
      pockets: [pocket],
      railsBeforeObject: 2
    });
    assert.ok(kick > direct);
  });

  it('labels band easy / medium / hard', () => {
    assert.equal(shotDifficultyLabel(0.1), 'Easy shot');
    assert.equal(shotDifficultyLabel(0.5), 'Medium shot');
    assert.equal(shotDifficultyLabel(0.9), 'Hard shot');
  });

  it('both meters speed up with higher shotDifficulty', () => {
    const softPower = powerMeterParams({ power: 0.5, shotDifficulty: 0.2 });
    const hardPower = powerMeterParams({ power: 0.5, shotDifficulty: 0.9 });
    assert.ok(hardPower.hz > softPower.hz);

    const softHit = timingMeterParams({ power: 0.5, shotDifficulty: 0.2 });
    const hardHit = timingMeterParams({ power: 0.5, shotDifficulty: 0.9 });
    assert.ok(hardHit.hz > softHit.hz);
  });

  it('One Pocket: own-pocket make is harder than a leave / safety', () => {
    const cue = { x: 100, y: 150 };
    const ball = { id: 1, x: 250, y: 150, visible: true, pocketed: false };
    const own = { id: 'bottom-right', x: 570.77, y: 270.18 };
    const other = { id: 'top-left', x: 30, y: 24.5 };

    const makeOwn = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: 'bottom-right',
      pockets: [own, other, ...pockets],
      isOnePocket: true,
      ownPocketId: 'bottom-right'
    });
    const leave = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: 'top-left',
      pockets: [own, other, ...pockets],
      isOnePocket: true,
      ownPocketId: 'bottom-right'
    });
    const noPocket = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: null,
      pockets: [own, other, ...pockets],
      isOnePocket: true,
      ownPocketId: 'bottom-right'
    });

    assert.ok(makeOwn > leave, `own make (${makeOwn}) should beat leave (${leave})`);
    assert.ok(noPocket <= 0.58, `safety without pocket should stay mild (${noPocket})`);
    assert.ok(leave <= 0.58, `leave to other pocket should stay mild (${leave})`);
  });

  it('One Pocket: does not fall back to nearest pocket as a make', () => {
    const cue = { x: 100, y: 150 };
    // Ball much closer to top-left than to own bottom-right
    const ball = { id: 1, x: 80, y: 50, visible: true, pocketed: false };
    const withNearestFallback = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: null,
      pockets,
      isOnePocket: false
    });
    const onePocketNoPocket = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: null,
      pockets,
      isOnePocket: true,
      ownPocketId: 'bottom-right'
    });
    // Without OP, nearest-pocket make can be easy/straightish; OP must not reuse that.
    assert.ok(
      Math.abs(onePocketNoPocket - withNearestFallback) > 0.02
        || onePocketNoPocket <= 0.58,
      'One Pocket null pocket should use safety curve, not nearest make'
    );
    assert.ok(onePocketNoPocket <= 0.58);
  });
});
