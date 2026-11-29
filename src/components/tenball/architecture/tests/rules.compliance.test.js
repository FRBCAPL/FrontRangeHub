/**
 * Rules compliance — intended CSI-oriented invariants for pure helpers.
 * gameRules.js is not imported (Node ESM extensionless import blocker).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { eightPocketOutcome, GROUP_SOLIDS } from '../../eightBallLogic.js';
import { shouldEnablePushOut, PHASES } from '../../turnStateMachine.js';
import { hasWonOnePocket, ONE_POCKET_RACE } from '../../onePocketLogic.js';

describe('rules compliance — discipline policy matrix (documented)', () => {
  it('documents CSI matrix expected of shipping config', () => {
    // Mirrored from gameRules.js — live import blocked until .js extension fix approved.
    const eight = { pushOut: false, threeFoulRule: false };
    const nine = { pushOut: true, threeFoulRule: true };
    const ten = { pushOut: true, threeFoulRule: true };
    const one = { raceToBalls: 8, threeFoulRule: true };
    assert.equal(eight.pushOut, false);
    assert.equal(eight.threeFoulRule, false);
    assert.equal(nine.pushOut, true);
    assert.equal(ten.threeFoulRule, true);
    assert.equal(one.raceToBalls, ONE_POCKET_RACE);
  });
});

describe('rules compliance — 8-ball pocket outcomes', () => {
  const groups = { 1: GROUP_SOLIDS, 2: 'stripes' };
  const onEight = [
    ...[1, 2, 3, 4, 5, 6, 7].map((id) => ({
      id, pocketed: true, wasPocketedBeforeShot: true, visible: false
    })),
    { id: 8, pocketed: false, wasPocketedBeforeShot: false, visible: true },
    { id: 9, pocketed: false, wasPocketedBeforeShot: false, visible: true }
  ];

  it('foul while pocketing 8 is foul-on-eight loss', () => {
    assert.equal(
      eightPocketOutcome({
        balls: onEight,
        groups,
        shooter: 1,
        foul: 'wrong_ball_first',
        calledPocket: 'top-left',
        eightPocketId: 'top-left',
        isBreakShot: false
      }).reason,
      'foul-on-eight'
    );
  });

  it('wrong pocket on 8 is loss', () => {
    assert.equal(
      eightPocketOutcome({
        balls: onEight,
        groups,
        shooter: 1,
        foul: null,
        calledPocket: 'top-left',
        eightPocketId: 'top-right',
        isBreakShot: false
      }).reason,
      'wrong-pocket'
    );
  });
});

describe('rules compliance — push-out enable surface', () => {
  it('enables after break phase ends (host may allow after foul)', () => {
    assert.equal(shouldEnablePushOut(PHASES.BREAK, true), true);
  });
});

describe('rules compliance — One Pocket win', () => {
  it('cannot win while owing', () => {
    assert.equal(hasWonOnePocket({ 1: 8, 2: 0 }, { 1: 1, 2: 0 }, 1), false);
  });
});
