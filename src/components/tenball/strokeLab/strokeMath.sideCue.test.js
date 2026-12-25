/**
 * Side Cue power: a firm stroke should deliver the Loaded / Try pace.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  powerFromSideCueStroke,
  sideCueLoadedPower,
  SIDE_CUE_FULL_STROKE_SPEED
} from './strokeMath.js';

const production = { powerScale: 1 };

describe('Side Cue stroke power', () => {
  it('lets a short Try-% pull reach Loaded on a firm return stroke', () => {
    const pull = 0.24;
    const loaded = sideCueLoadedPower(pull, production);
    // 200ms to return a 24% draw.
    const pace = pull / 200;
    const hit = powerFromSideCueStroke(pace, pull, production);
    assert.ok(Math.abs(hit - loaded) < 0.015, `Hit ${hit} should match Loaded ${loaded}`);
  });

  it('does not require a full-rail mouse speed to pocket-pace a short pull', () => {
    const pull = 0.26;
    // Old mapping treated 0.0012 rail/ms as a crawl and delivered about 5%.
    const hit = powerFromSideCueStroke(0.0012, pull, production);
    assert.ok(hit > 0.2, `short-pull Hit ${hit} should stay near the 26% draw`);
  });

  it('keeps a slow push softer than the Loaded ceiling', () => {
    const pull = 0.5;
    const loaded = sideCueLoadedPower(pull, production);
    const slow = powerFromSideCueStroke(pull / 520, pull, production);
    assert.ok(slow < loaded * 0.75, `slow Hit ${slow} should stay under Loaded ${loaded}`);
    assert.ok(slow > 0.08, `slow Hit ${slow} should still move the cue ball`);
  });

  it('never lets a short pull exceed its Loaded power', () => {
    const pull = 0.2;
    const loaded = sideCueLoadedPower(pull, production);
    const blasted = powerFromSideCueStroke(SIDE_CUE_FULL_STROKE_SPEED, pull, production);
    assert.ok(blasted <= loaded + 1e-9);
    assert.ok(Math.abs(blasted - loaded) < 1e-9);
  });
});
