import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCoachTip } from '../../coach/evaluateCoachTip.js';

describe('evaluateCoachTip ball-in-hand', () => {
  it('uses kitchen copy for One Pocket scratch BIH during play', () => {
    const tip = evaluateCoachTip({
      lessonOn: true,
      ballInHand: true,
      phase: 'play',
      cueRegion: 'kitchen',
      isOnePocket: true,
      lowestId: 1,
      isRotation: false
    });
    assert.equal(tip?.key, 'coach-bih-kitchen');
    assert.match(tip.text, /kitchen/i);
    assert.doesNotMatch(tip.text, /anywhere/i);
    assert.doesNotMatch(tip.text, /\b1\b/);
  });

  it('keeps anywhere copy for rotation BIH in play', () => {
    const tip = evaluateCoachTip({
      lessonOn: true,
      ballInHand: true,
      phase: 'play',
      cueRegion: 'anywhere',
      isRotation: true,
      lowestId: 3
    });
    assert.equal(tip?.key, 'coach-bih-play');
    assert.match(tip.text, /anywhere/i);
    assert.match(tip.text, /3/);
  });

  it('still uses break kitchen tip on the opening break', () => {
    const tip = evaluateCoachTip({
      lessonOn: true,
      ballInHand: true,
      phase: 'break',
      cueRegion: 'kitchen'
    });
    assert.equal(tip?.key, 'coach-bih-break');
  });
});
