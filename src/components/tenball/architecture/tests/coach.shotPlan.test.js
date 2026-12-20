import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { planCoachAdvice } from '../../coach/shotCoach.js';

const pockets = [
  { x: 30, y: 24.5, id: 'top-left' },
  { x: 570.77, y: 24.5, id: 'top-right' },
  { x: 30, y: 270.18, id: 'bottom-left' },
  { x: 570.77, y: 270.18, id: 'bottom-right' },
  { x: 300.385, y: 24.5, id: 'top-center' },
  { x: 300.385, y: 270.18, id: 'bottom-center' }
];

const plan = (cue, balls) => planCoachAdvice({
  cue,
  balls,
  pockets,
  rotation: true,
  calledBall: 1,
  ballRadius: 7.5
});

describe('planCoachAdvice table read', () => {
  it('recommends a direct pot when the line is open', () => {
    const advice = plan({ x: 160, y: 150 }, [{ id: 1, x: 320, y: 150 }]);
    assert.match(advice.card.title, /Play the 1/);
    assert.equal(advice.options[0]?.pocketId != null, true);
    assert.doesNotMatch(advice.card.line, /direct line is blocked/i);
  });

  it('does not call an open hit on the 1 a blocked kick when the pockets are covered', () => {
    const advice = plan(
      { x: 291.67, y: 175.65 },
      [
        { id: 1, x: 448.78, y: 156.88 },
        { id: 9, x: 478.88, y: 150.43 },
        { id: 3, x: 440.97, y: 95.91 },
        { id: 4, x: 490.36, y: 202.13 },
        { id: 7, x: 176.87, y: 183.93 },
        { id: 2, x: 520.20, y: 70.64 },
        { id: 5, x: 435.81, y: 206.31 }
      ]
    );
    assert.doesNotMatch(advice.card.title, /Kick/i);
    assert.doesNotMatch(advice.card.line, /direct line is blocked/i);
    assert.match(advice.card.line, /You can hit the 1/);
    assert.match(advice.card.line, /2 covers the top-right/);
    assert.match(advice.card.line, /4 covers the bottom-right/);
  });

  it('still offers a kick when a ball sits in front of the 1', () => {
    const advice = plan(
      { x: 120, y: 150 },
      [
        { id: 1, x: 360, y: 150 },
        { id: 2, x: 230, y: 150 }
      ]
    );
    assert.match(advice.card.title, /Kick/);
    assert.match(advice.card.line, /2 is in front of the 1/);
  });
});
