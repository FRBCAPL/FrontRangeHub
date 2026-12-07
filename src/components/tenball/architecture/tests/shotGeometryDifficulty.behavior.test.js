import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { classifyAimShot } from '../../shotAimClassification.js';
import {
  applyShotTypeModifier,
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

  it('max tip english raises an easy line out of Easy', () => {
    const cue = { x: 100, y: 150 };
    const ball = { id: 1, x: 280, y: 150, visible: true, pocketed: false };
    const pocket = { id: 'bottom-right', x: 570, y: 150 };
    const plain = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: 'bottom-right',
      pockets: [pocket],
      english: 0
    });
    const draw = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: 'bottom-right',
      pockets: [pocket],
      english: 1
    });
    assert.ok(draw > plain + 0.25);
    assert.equal(shotDifficultyLabel(plain), 'Easy shot');
    assert.notEqual(shotDifficultyLabel(draw), 'Easy shot');

    const meter = timingMeterParams({ power: 0.4, english: 1, shotDifficulty: draw });
    assert.notEqual(shotDifficultyLabel(meter.difficulty), 'Easy shot');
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

  it('safety intent and push-out use leave curve, not make', () => {
    const cue = { x: 100, y: 150 };
    const ball = { id: 1, x: 250, y: 150, visible: true, pocketed: false };
    const thinPocket = { id: 'thin', x: 250, y: 24.5 };
    const make = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: 'thin',
      pockets: [thinPocket, ...pockets]
    });
    const safety = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: 'thin',
      pockets: [thinPocket, ...pockets],
      safetyIntent: true
    });
    const push = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: 'thin',
      pockets: [thinPocket, ...pockets],
      isPushOut: true
    });
    assert.ok(safety < make, `safety (${safety}) should be milder than make (${make})`);
    assert.ok(push < make, `push-out (${push}) should be milder than make (${make})`);
    assert.ok(safety <= 0.58);
    assert.ok(push <= 0.58);
  });

  it('bank and combo raise make difficulty over a direct cut', () => {
    const cue = { x: 100, y: 150 };
    const ball = { id: 1, x: 250, y: 150, visible: true, pocketed: false };
    const pocket = { id: 'line', x: 500, y: 150 };
    const direct = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: 'line',
      pockets: [pocket],
      shotKind: 'direct'
    });
    const bank = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: 'line',
      pockets: [pocket],
      shotKind: 'bank',
      objectRailsBeforePocket: 1
    });
    const combo = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: 'line',
      pockets: [pocket],
      shotKind: 'combo',
      isCombo: true
    });
    assert.ok(bank > direct, `bank (${bank}) > direct (${direct})`);
    assert.ok(combo > direct, `combo (${combo}) > direct (${direct})`);
    assert.ok(applyShotTypeModifier(0.4, { kind: 'kick', kickRails: 2 }) > 0.4);
  });

  it('classifyAimShot tags kick, bank, and combo from trajectory hints', () => {
    const kick = classifyAimShot({
      cueRailsBeforeObject: 2,
      ballId: 1,
      trajectories: { firstObjectId: 1, 1: { points: [{ x: 1, y: 1 }] } }
    });
    assert.equal(kick.kind, 'kick');

    const bank = classifyAimShot({
      cueRailsBeforeObject: 0,
      ballId: 3,
      trajectories: {
        firstObjectId: 3,
        3: { points: [{ x: 1, y: 1, bounced: true }, { x: 2, y: 2, pocketed: true }] }
      }
    });
    assert.equal(bank.kind, 'bank');
    assert.ok(bank.objectRails >= 1);

    const combo = classifyAimShot({
      cueRailsBeforeObject: 0,
      ballId: 5,
      trajectories: {
        firstObjectId: 2,
        5: { points: [{ x: 1, y: 1, collision: true }, { x: 2, y: 2, pocketed: true }] }
      }
    });
    assert.equal(combo.kind, 'combo');
    assert.equal(combo.isCombo, true);
  });

  it('without pocket and without nearest fallback, uses leave curve', () => {
    const cue = { x: 100, y: 150 };
    const ball = { id: 1, x: 250, y: 150, visible: true, pocketed: false };
    const leave = estimateShotDifficulty({
      cueBall: cue,
      balls: [ball],
      ballId: 1,
      pocketId: null,
      pockets,
      allowNearestPocketFallback: false
    });
    assert.ok(leave <= 0.58);
  });
});
