/**
 * Play Pool — Correctness and Multiplayer Hardening.
 * M10: frontend test discovery includes every Play Pool suite.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { basename } from 'node:path';
import { discoverTests } from './run-phase1.mjs';

describe('M10 Play Pool test discovery', () => {
  it('includes suites that the previous manual list omitted', () => {
    const names = discoverTests().map((file) => basename(file));
    for (const required of [
      'coach.evaluateTip.test.js',
      'coach.shotPlan.test.js',
      'shotGeometryDifficulty.behavior.test.js',
      'shotPowerDifficulty.behavior.test.js',
      'compactPlayerLabel.test.js',
      'sessionTally.test.js',
      'gamesAndMatches.test.js',
      'shotStatsTracker.test.js',
      'eightBallLogic.test.js',
      'hardening.pushOutMoney.test.js',
      'hardening.calledShot.test.js',
      'hardening.onlineFlight.test.js'
    ]) {
      assert.ok(names.includes(required), `missing ${required}`);
    }
  });

  it('discovers each test file once', () => {
    const files = discoverTests();
    assert.equal(new Set(files).size, files.length);
    assert.ok(files.length >= 40);
  });
});
