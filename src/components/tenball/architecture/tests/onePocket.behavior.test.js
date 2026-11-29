import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ONE_POCKET_RACE,
  FOOT_POCKET_TOP,
  FOOT_POCKET_BOTTOM,
  assignTargetPockets,
  classifyOnePocketPocketed,
  applyFoulBallPenalty,
  clearOwesAfterScoring,
  hasWonOnePocket
} from '../../onePocketLogic.js';

describe('onePocketLogic behavior', () => {
  it('race is 8', () => {
    assert.equal(ONE_POCKET_RACE, 8);
  });

  it('assigns opposite foot pockets', () => {
    const t = assignTargetPockets(FOOT_POCKET_TOP, 1);
    assert.equal(t[1], FOOT_POCKET_TOP);
    assert.equal(t[2], FOOT_POCKET_BOTTOM);
  });

  it('classifies own / opponent / illegal pockets', () => {
    const targets = { 1: FOOT_POCKET_TOP, 2: FOOT_POCKET_BOTTOM };
    const { forShooter, forOpponent, illegal } = classifyOnePocketPocketed(
      [
        { id: 1, pocketedPocket: FOOT_POCKET_TOP },
        { id: 2, pocketedPocket: FOOT_POCKET_BOTTOM },
        { id: 3, pocketedPocket: 'top-left' }
      ],
      targets,
      1
    );
    assert.deepEqual(forShooter.map((b) => b.id), [1]);
    assert.deepEqual(forOpponent.map((b) => b.id), [2]);
    assert.deepEqual(illegal.map((b) => b.id), [3]);
  });

  it('scratch makes opponent-pocket balls illegal', () => {
    const targets = { 1: FOOT_POCKET_TOP, 2: FOOT_POCKET_BOTTOM };
    const { forOpponent, illegal } = classifyOnePocketPocketed(
      [{ id: 2, pocketedPocket: FOOT_POCKET_BOTTOM }],
      targets,
      1,
      { scratchCue: true }
    );
    assert.equal(forOpponent.length, 0);
    assert.equal(illegal.length, 1);
  });

  it('foul penalty spots scored ball or adds owe', () => {
    const withScore = applyFoulBallPenalty(
      { 1: 2, 2: 0 },
      { 1: 0, 2: 0 },
      { 1: [5, 6], 2: [] },
      1
    );
    assert.equal(withScore.scores[1], 1);
    assert.equal(withScore.spottedId, 6);

    const owe = applyFoulBallPenalty(
      { 1: 0, 2: 0 },
      { 1: 0, 2: 0 },
      { 1: [], 2: [] },
      1
    );
    assert.equal(owe.owed[1], 1);
  });

  it('clearing owes after scoring spots balls', () => {
    const cleared = clearOwesAfterScoring(
      { 1: 3, 2: 0 },
      { 1: 2, 2: 0 },
      { 1: [4, 5, 6], 2: [] },
      1
    );
    assert.equal(cleared.owed[1], 0);
    assert.equal(cleared.scores[1], 1);
    assert.deepEqual(cleared.spotIds, [6, 5]);
  });

  it('win requires race and zero owes', () => {
    assert.equal(hasWonOnePocket({ 1: 8, 2: 0 }, { 1: 0, 2: 0 }, 1), true);
    assert.equal(hasWonOnePocket({ 1: 8, 2: 0 }, { 1: 1, 2: 0 }, 1), false);
  });
});
