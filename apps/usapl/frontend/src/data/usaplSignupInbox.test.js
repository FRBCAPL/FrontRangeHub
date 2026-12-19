import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  sortUsaplSignups,
  usaplAddressLine,
  usaplPhoneHref,
  usaplSignupIsDone,
  usaplSignupKindLabel,
} from './usaplSignupInbox.js';

describe('signup inbox helpers', () => {
  it('treats only placed signups as finished', () => {
    assert.equal(usaplSignupIsDone('placed'), true);
    assert.equal(usaplSignupIsDone('new'), false);
    assert.equal(usaplSignupIsDone('reviewed'), false);
  });

  it('labels the join type', () => {
    assert.equal(usaplSignupKindLabel('full_team'), 'Full team');
    assert.equal(usaplSignupKindLabel('partial_team'), 'Partial team');
    assert.equal(usaplSignupKindLabel('individual'), 'Just me');
  });

  it('puts unfinished signups first, newest within each group', () => {
    const sorted = sortUsaplSignups([
      { id: 'done', status: 'placed', created_at: '2026-12-19T08:00:00Z' },
      { id: 'old-new', status: 'new', created_at: '2026-12-18T08:00:00Z' },
      { id: 'working', status: 'reviewed', created_at: '2026-12-19T07:00:00Z' },
      { id: 'fresh', status: 'new', created_at: '2026-12-19T09:00:00Z' },
    ]);
    assert.deepEqual(sorted.map((row) => row.id), ['fresh', 'old-new', 'working', 'done']);
  });

  it('builds a phone link and an address line', () => {
    assert.equal(usaplPhoneHref('(719) 396-0234'), '7193960234');
    assert.equal(
      usaplAddressLine({ address: '1 Main', city: 'Pueblo', state: 'CO', zip: '81001' }),
      '1 Main · Pueblo, CO · 81001'
    );
  });
});
