/**
 * Behavior regression for eightBallLogic — current helper outputs.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GROUP_SOLIDS,
  GROUP_STRIPES,
  assignGroupsFromShot,
  eightPocketOutcome,
  legalObjectBallIds,
  shotContinuesInEight,
  tableIsOpen
} from '../../eightBallLogic.js';

const solidsCleared = [1, 2, 3, 4, 5, 6, 7].map((id) => ({
  id,
  pocketed: true,
  wasPocketedBeforeShot: true,
  visible: false
}));

const onEightTable = [
  ...solidsCleared,
  { id: 8, pocketed: false, wasPocketedBeforeShot: false, visible: true },
  { id: 9, pocketed: false, wasPocketedBeforeShot: false, visible: true }
];

const groups = { 1: GROUP_SOLIDS, 2: GROUP_STRIPES };

describe('eightBallLogic behavior', () => {
  it('open table has no groups', () => {
    assert.equal(tableIsOpen({ 1: null, 2: null }), true);
  });

  it('assigns groups from first group ball pocketed', () => {
    const next = assignGroupsFromShot({ 1: null, 2: null }, [5, 12], 1);
    assert.equal(next[1], GROUP_SOLIDS);
    assert.equal(next[2], GROUP_STRIPES);
  });

  it('continues when own group ball falls', () => {
    assert.equal(shotContinuesInEight([3], groups, 1), true);
    assert.equal(shotContinuesInEight([12], groups, 1), false);
  });

  it('on eight, legal hit is only the 8', () => {
    const ids = legalObjectBallIds(onEightTable, groups, 1);
    assert.deepEqual(ids, [8]);
  });

  it('legal called 8 is win', () => {
    const balls = onEightTable.map((b) => (
      b.id === 8 ? { ...b, pocketed: true, visible: false } : b
    ));
    // eightPocketOutcome uses isOnEight with 8 treated as still up in caller;
    // pass balls with 8 not pocketed for onEight check path used by production:
    const forCheck = onEightTable;
    assert.equal(
      eightPocketOutcome({
        balls: forCheck,
        groups,
        shooter: 1,
        foul: null,
        calledPocket: 'top-left',
        eightPocketId: 'top-left',
        isBreakShot: false
      }).type,
      'win'
    );
    void balls;
  });

  it('scratch on eight is loss', () => {
    assert.equal(
      eightPocketOutcome({
        balls: onEightTable,
        groups,
        shooter: 1,
        foul: 'scratch',
        calledPocket: 'top-left',
        eightPocketId: 'top-left',
        isBreakShot: false
      }).reason,
      'scratch-on-eight'
    );
  });

  it('early eight is loss', () => {
    const early = [
      { id: 1, pocketed: false, wasPocketedBeforeShot: false, visible: true },
      { id: 8, pocketed: false, wasPocketedBeforeShot: false, visible: true }
    ];
    assert.equal(
      eightPocketOutcome({
        balls: early,
        groups,
        shooter: 1,
        foul: null,
        calledPocket: 'top-left',
        eightPocketId: 'top-left',
        isBreakShot: false
      }).reason,
      'early-eight'
    );
  });

  it('8 on break spots', () => {
    assert.equal(
      eightPocketOutcome({
        balls: onEightTable,
        groups,
        shooter: 1,
        foul: null,
        calledPocket: 'top-left',
        eightPocketId: 'top-left',
        isBreakShot: true
      }).type,
      'spot'
    );
  });

  it('eight with last group ball is loss', () => {
    const lastGroupWithEight = [
      { id: 1, pocketed: true, wasPocketedBeforeShot: true, visible: false },
      { id: 7, pocketed: true, wasPocketedBeforeShot: false, visible: false },
      { id: 8, pocketed: true, wasPocketedBeforeShot: false, visible: false },
      { id: 9, pocketed: false, wasPocketedBeforeShot: false, visible: true }
    ];
    assert.equal(
      eightPocketOutcome({
        balls: lastGroupWithEight,
        groups,
        shooter: 1,
        foul: null,
        calledPocket: 'top-left',
        eightPocketId: 'top-left',
        isBreakShot: false
      }).reason,
      'eight-with-last-group'
    );
  });
});
