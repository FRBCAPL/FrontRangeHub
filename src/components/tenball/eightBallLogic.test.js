import assert from 'node:assert/strict';
import { eightPocketOutcome, GROUP_SOLIDS } from './eightBallLogic.js';

const solidsCleared = [1, 2, 3, 4, 5, 6, 7].map((id) => ({
  id,
  pocketed: true,
  wasPocketedBeforeShot: true,
  visible: false
}));

const onEightTable = [
  ...solidsCleared,
  { id: 8, pocketed: true, wasPocketedBeforeShot: false, visible: false },
  { id: 9, pocketed: false, wasPocketedBeforeShot: false, visible: true }
];

const groups = { 1: GROUP_SOLIDS, 2: 'stripes' };

assert.equal(
  eightPocketOutcome({
    balls: onEightTable,
    groups,
    shooter: 1,
    foul: null,
    calledPocket: 'top-left',
    eightPocketId: 'top-left',
    isBreakShot: false
  }).type,
  'win'
);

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

console.log('eightBallLogic.test.js: ok');
