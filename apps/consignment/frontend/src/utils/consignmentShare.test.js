import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consignmentFacebookTarget, facebookShareUrl, isShareItemNumber, shareItemPost, shareItemText, shareItemUrl } from './consignmentShare.js';

const cue = {
  item_number: 'FRPL-0002',
  category: 'cues',
  name: 'Joss Cue',
  description: 'A rare cue from 2006.',
};

test('share text names the item and includes its description', () => {
  assert.equal(shareItemText(cue), 'Cue #0002 — Joss Cue\nA rare cue from 2006.\nFront Range Pool Hub shop');
  assert.equal(shareItemText({ name: '' }), 'Shop item\nFront Range Pool Hub shop');
});

test('the copied link is the public item page Facebook can read', () => {
  assert.equal(shareItemUrl(cue), consignmentFacebookTarget('FRPL-0002'));
});

test('Facebook is given a public item page, not a localhost link', () => {
  const page = consignmentFacebookTarget('FRPL-0002');
  assert.equal(page, 'https://frontrangepool.com/item-share/FRPL-0002.html');
  assert.equal(shareItemPost(cue), `${shareItemText(cue)}\n${page}`);
  assert.equal(facebookShareUrl('FRPL-0002'), `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(page)}`);
});

test('only a plain item number is accepted from a share link', () => {
  assert.equal(isShareItemNumber('FRPL-0002'), true);
  assert.equal(isShareItemNumber('FRPL-0002/admin'), false);
  assert.equal(isShareItemNumber(''), false);
  assert.equal(isShareItemNumber('../secret'), false);
});
