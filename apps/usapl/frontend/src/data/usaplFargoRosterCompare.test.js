import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { playerCompareKey, postedRosterMatcher } from './usaplFargoRosterCompare.js';

describe('postedRosterMatcher', () => {
  it('ignores case and punctuation in names', () => {
    assert.equal(playerCompareKey("Pat O'Neil"), playerCompareKey('pat oneil'));
  });

  it('matches exact and loose names, not different people', () => {
    const onRoster = postedRosterMatcher([
      { name: 'Amy Lee' }, { name: 'Dee Crosby' }, { name: 'Bob Smith' }, { name: 'Eric Dubuck' },
    ]);
    assert.equal(onRoster('amy lee'), true);
    assert.equal(onRoster('William Dee Crosby'), true);
    assert.equal(onRoster('Robert Smith'), false);
    assert.equal(onRoster('B. Smith'), true);
    assert.equal(onRoster('Eric DeRush'), false);
    assert.equal(onRoster('Cher'), false);
  });

  it('matches near-identical spellings, accents and spacing', () => {
    const onRoster = postedRosterMatcher([
      { name: 'Eric DeBusk' }, { name: 'Andrew Antonela' }, { name: 'José Ruiz' }, { name: 'Tom Lee' },
    ]);
    assert.equal(onRoster('Eric Debusk'), true);
    assert.equal(onRoster('Eric De Busk'), true);
    assert.equal(onRoster('Eric Debuske'), true);
    assert.equal(onRoster('Andrew Antenola'), true);
    assert.equal(onRoster('Andy Antenola'), true);
    assert.equal(onRoster('Jose Ruiz'), true);
    assert.equal(onRoster('Tim Lee'), false);
    assert.equal(onRoster('Mark Antenola'), false);
  });

  it('handles an empty roster', () => {
    assert.equal(postedRosterMatcher([])('Anyone'), false);
    assert.equal(postedRosterMatcher(undefined)('Anyone'), false);
  });
});
