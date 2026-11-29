/**
 * Shot execution policy (timing meter) — separate from physics.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  timingMeterParams,
  timingErrorFromOffset,
  isPerfectTiming,
  isSweetTiming
} from '../../shotTimingDifficulty.js';

describe('shotTimingDifficulty behavior (policy layer)', () => {
  it('soft shot is slower and wider than hard spun shot', () => {
    const soft = timingMeterParams({ power: 0.1, english: 0 });
    const hard = timingMeterParams({ power: 1, english: 1 });
    assert.ok(soft.hz < hard.hz);
    assert.ok(soft.sweetHalf > hard.sweetHalf);
  });

  it('dead center timing is perfect', () => {
    const miss = timingErrorFromOffset(0, 0.2);
    assert.equal(miss, 0);
    assert.equal(isPerfectTiming(miss), true);
  });

  it('in-green residual is sweet; far miss is not', () => {
    const sweet = timingErrorFromOffset(0.05, 0.2);
    assert.equal(isSweetTiming(sweet), true);
    const miss = timingErrorFromOffset(0.9, 0.1);
    assert.equal(isSweetTiming(miss), false);
    assert.ok(Math.abs(miss) > 0.2);
  });
});
