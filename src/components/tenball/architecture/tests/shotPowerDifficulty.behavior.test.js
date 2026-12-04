import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  powerMeterParams,
  powerErrorFromOffset,
  applyPowerAccuracy,
  spinScaleFromDeliveredPower,
  scaleEnglishAmountForSpeed,
  POWER_ACCURACY_SCALE
} from '../../shotPowerDifficulty.js';
import { createShippingLocalPolicy, STRIKE_KIND } from '../../session/shippingLocalPolicy.js';

describe('power accuracy meter', () => {
  it('harder with power, english, and kick rails', () => {
    const easy = powerMeterParams({ power: 0.2, english: 0, railsBeforeObject: 0 });
    const hard = powerMeterParams({ power: 1, english: 1, railsBeforeObject: 2 });
    assert.ok(hard.difficulty > easy.difficulty);
    assert.ok(hard.sweetHalf < easy.sweetHalf);
    assert.ok(hard.hz > easy.hz);
    assert.equal(hard.rails, 2);
  });

  it('without shotDifficulty, meter speed scales with the power control', () => {
    const soft = powerMeterParams({ power: 0.3, english: 0, railsBeforeObject: 0 });
    const mid = powerMeterParams({ power: 0.6, english: 0, railsBeforeObject: 0 });
    const firm = powerMeterParams({ power: 1, english: 0, railsBeforeObject: 0 });
    assert.ok(mid.hz > soft.hz);
    assert.ok(firm.hz > mid.hz);
  });

  it('with shotDifficulty, geometry drives speed more than power', () => {
    const easyLine = powerMeterParams({ power: 1, shotDifficulty: 0.2 });
    const hardLine = powerMeterParams({ power: 0.3, shotDifficulty: 0.85 });
    assert.ok(hardLine.hz > easyLine.hz);
  });

  it('center is perfect; left miss = more power; right miss = less; outer scales with distance', () => {
    const half = 0.15;
    assert.equal(powerErrorFromOffset(0, half), 0);
    // Left of green → positive (more power)
    const left = powerErrorFromOffset(-0.8, half);
    assert.ok(left > 0.2, `left miss should add power, got ${left}`);
    // Right of green → negative (less power)
    const right = powerErrorFromOffset(0.8, half);
    assert.ok(right < -0.2, `right miss should cut power, got ${right}`);
    // Farther past green → larger |error|
    const nearEdge = Math.abs(powerErrorFromOffset(-(half + 0.05), half));
    const farRail = Math.abs(powerErrorFromOffset(-1, half));
    assert.ok(farRail > nearEdge);
  });

  it('in green stays close to selected power', () => {
    const half = 0.2;
    const edge = powerErrorFromOffset(half * 0.9, half);
    assert.ok(Math.abs(edge) <= 0.08);
    assert.ok(edge < 0, 'slight right-in-green still softens a touch');
  });

  it('applyPowerAccuracy keeps perfect power and clamps range', () => {
    assert.equal(applyPowerAccuracy(0.7, 0), 0.7);
    const soft = applyPowerAccuracy(0.7, -1);
    const firm = applyPowerAccuracy(0.7, 1);
    assert.ok(soft < 0.7 && soft >= 0.05);
    assert.ok(firm > 0.7 && firm <= 1);
    assert.ok(Math.abs((0.7 * (1 - POWER_ACCURACY_SCALE)) - soft) < 1e-9);
  });

  it('faster delivered power reduces tip english; softer keeps more', () => {
    assert.ok(spinScaleFromDeliveredPower(0.2) > spinScaleFromDeliveredPower(0.9));
    const soft = scaleEnglishAmountForSpeed(1, 0.25);
    const hard = scaleEnglishAmountForSpeed(1, 1);
    assert.ok(soft > hard);
    assert.ok(soft <= 1 && hard >= 0.65);
  });

  it('shipping policy: powerOffset → speed; timingOffset → aim (+ soft tip outside green)', () => {
    const policy = createShippingLocalPolicy({ random: () => 0.5 });
    const base = policy.resolveStrike({
      angle: 0.4,
      power: 0.8,
      timingOffset: 0,
      powerOffset: 0,
      english: 0,
      englishDirection: 90,
      strikeKind: STRIKE_KIND.HUMAN
    });
    const soft = policy.resolveStrike({
      angle: 0.4,
      power: 0.8,
      timingOffset: 0,
      powerOffset: -0.5,
      english: 0,
      englishDirection: 90,
      strikeKind: STRIKE_KIND.HUMAN
    });
    const firm = policy.resolveStrike({
      angle: 0.4,
      power: 0.8,
      timingOffset: 0,
      powerOffset: 0.5,
      english: 0,
      englishDirection: 90,
      strikeKind: STRIKE_KIND.HUMAN
    });
    const aimMiss = policy.resolveStrike({
      angle: 0.4,
      power: 0.8,
      timingOffset: 0.08,
      powerOffset: 0,
      english: 0,
      englishDirection: 90,
      strikeKind: STRIKE_KIND.HUMAN
    });
    assert.equal(base.ok && soft.ok && firm.ok && aimMiss.ok, true);
    assert.ok(soft.strike.resolvedPower < base.strike.resolvedPower);
    assert.ok(firm.strike.resolvedPower > base.strike.resolvedPower);
    assert.equal(aimMiss.strike.resolvedPower, base.strike.resolvedPower);
    assert.notEqual(aimMiss.strike.resolvedAngle, base.strike.resolvedAngle);

    const softSpin = policy.resolveStrike({
      angle: 0,
      power: 0.3,
      timingOffset: 0,
      powerOffset: 0,
      english: 1,
      englishDirection: 0,
      strikeKind: STRIKE_KIND.HUMAN
    });
    const hardSpin = policy.resolveStrike({
      angle: 0,
      power: 1,
      timingOffset: 0,
      powerOffset: 0,
      english: 1,
      englishDirection: 0,
      strikeKind: STRIKE_KIND.HUMAN
    });
    assert.equal(softSpin.ok && hardSpin.ok, true);
    const softMag = Math.hypot(softSpin.strike.spinFollow, softSpin.strike.spinSide);
    const hardMag = Math.hypot(hardSpin.strike.spinFollow, hardSpin.strike.spinSide);
    assert.ok(softMag > hardMag, `soft should keep more spin (${softMag} vs ${hardMag})`);

    // Green aim miss keeps tip; outside-green aim miss soft-scrubs tip.
    const tipClean = policy.resolveStrike({
      angle: 0,
      power: 0.5,
      timingOffset: 0,
      powerOffset: 0,
      english: 1,
      englishDirection: 0,
      strikeKind: STRIKE_KIND.HUMAN
    });
    const tipGreen = policy.resolveStrike({
      angle: 0,
      power: 0.5,
      timingOffset: 0.08,
      powerOffset: 0,
      english: 1,
      englishDirection: 0,
      strikeKind: STRIKE_KIND.HUMAN
    });
    const tipOutside = policy.resolveStrike({
      angle: 0,
      power: 0.5,
      timingOffset: 0.55,
      powerOffset: 0,
      english: 1,
      englishDirection: 0,
      strikeKind: STRIKE_KIND.HUMAN
    });
    assert.equal(tipClean.ok && tipGreen.ok && tipOutside.ok, true);
    const cleanMag = Math.hypot(tipClean.strike.spinFollow, tipClean.strike.spinSide);
    const greenMag = Math.hypot(tipGreen.strike.spinFollow, tipGreen.strike.spinSide);
    const outsideMag = Math.hypot(tipOutside.strike.spinFollow, tipOutside.strike.spinSide);
    assert.ok(Math.abs(cleanMag - greenMag) < 1e-9, 'green aim should keep tip english');
    assert.ok(outsideMag < cleanMag, `outside aim should scrub tip (${outsideMag} vs ${cleanMag})`);
    assert.notEqual(tipOutside.strike.spinSide, tipClean.strike.spinSide);
  });
});
