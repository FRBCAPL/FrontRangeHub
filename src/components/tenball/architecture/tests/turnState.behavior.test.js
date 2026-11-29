import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PHASES,
  isBreak,
  isPlay,
  nextPhaseAfterShot,
  shouldEnablePushOut,
  canShowPushOut
} from '../../turnStateMachine.js';

describe('turnStateMachine behavior', () => {
  it('phase helpers', () => {
    assert.equal(isBreak(PHASES.BREAK), true);
    assert.equal(isPlay(PHASES.PLAY), true);
  });

  it('break → play when balls stopped', () => {
    assert.equal(nextPhaseAfterShot(PHASES.BREAK, true), PHASES.PLAY);
    assert.equal(nextPhaseAfterShot(PHASES.BREAK, false), PHASES.BREAK);
    assert.equal(nextPhaseAfterShot(PHASES.PLAY, true), PHASES.PLAY);
  });

  it('push-out enable is phase-break + stopped (foul gating lives in host)', () => {
    assert.equal(shouldEnablePushOut(PHASES.BREAK, true), true);
    assert.equal(shouldEnablePushOut(PHASES.PLAY, true), false);
  });

  it('push-out UI only in play when available', () => {
    assert.equal(canShowPushOut(PHASES.PLAY, true), true);
    assert.equal(canShowPushOut(PHASES.BREAK, true), false);
    assert.equal(canShowPushOut(PHASES.PLAY, false), false);
  });
});
