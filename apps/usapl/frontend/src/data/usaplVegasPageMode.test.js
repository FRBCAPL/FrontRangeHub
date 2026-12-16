import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { displayVegasWinners, vegasWinnerTickerItems } from './usaplVegasPageMode.js';

const finished = {
  complete: true,
  qualifiers: [{ teamId: 'a' }, { teamId: 'b' }],
  teamById: {
    a: { name: 'Upper Side' },
    b: { name: 'Lower Side' },
  },
};

describe('displayVegasWinners', () => {
  it('uses typed names and locations even when the bracket also has qualifiers', () => {
    const shown = displayVegasWinners(
      {
        winnerOne: ' Typed One ',
        placeOne: ' Legends ',
        winnerTwo: 'Typed Two',
        placeTwo: 'Cue Club',
      },
      finished
    );
    assert.deepEqual(shown, {
      winners: [
        { name: 'Typed One', place: 'Legends' },
        { name: 'Typed Two', place: 'Cue Club' },
      ],
      source: 'typed',
    });
  });

  it('uses a single typed name without mixing in the bracket', () => {
    const shown = displayVegasWinners({ winnerOne: 'Only One', placeOne: '', winnerTwo: '' }, finished);
    assert.deepEqual(shown.winners, [{ name: 'Only One', place: '' }]);
    assert.equal(shown.source, 'typed');
  });

  it('falls back to a finished bracket when both boxes are blank', () => {
    const shown = displayVegasWinners({ winnerOne: '', winnerTwo: '  ' }, finished);
    assert.deepEqual(shown, {
      winners: [
        { name: 'Upper Side', place: '' },
        { name: 'Lower Side', place: '' },
      ],
      source: 'bracket',
    });
  });

  it('does not use an unfinished bracket', () => {
    const shown = displayVegasWinners(
      { winnerOne: '', winnerTwo: '' },
      { ...finished, complete: false }
    );
    assert.deepEqual(shown, { winners: [], source: 'none' });
  });

  it('builds ticker lines as team and location', () => {
    const items = vegasWinnerTickerItems([
      { name: 'Typed One', place: 'Legends' },
      { name: 'Typed Two', place: '' },
    ]);
    assert.deepEqual(items.map((item) => item.text), ['Typed One · Legends', 'Typed Two']);
  });
});