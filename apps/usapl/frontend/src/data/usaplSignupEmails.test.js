import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  usaplSignupEmailDraft,
  usaplSignupEmailLooksValid,
  usaplSignupEmailRecipients,
} from './usaplSignupEmails.js';

const signup = {
  kind: 'individual',
  division_id: 'wed',
  captain: { firstName: 'Ben', lastName: 'Werb', email: 'ben@example.com' },
  players: [
    { firstName: 'Pat', lastName: 'Lee', email: 'pat@example.com' },
    { firstName: 'Ben', lastName: 'Werb', email: 'BEN@example.com' },
    { firstName: 'No', lastName: 'Email' },
  ],
};

describe('signup emails', () => {
  it('lists each signup email once', () => {
    assert.deepEqual(
      usaplSignupEmailRecipients(signup).map((row) => row.email),
      ['ben@example.com', 'pat@example.com']
    );
  });

  it('writes a received draft with the player name', () => {
    const draft = usaplSignupEmailDraft('received', signup, [{ id: 'wed', shortName: 'Wednesday' }]);
    assert.equal(draft.subject, 'We received your Front Range USA Pool League signup');
    assert.match(draft.message, /^Hi Ben,/);
    assert.match(draft.message, /Just me · Wednesday/);
  });

  it('accepts a saved address and rejects a blank one', () => {
    assert.equal(usaplSignupEmailLooksValid('  homero@example.com '), true);
    assert.equal(usaplSignupEmailLooksValid(''), false);
    assert.equal(usaplSignupEmailLooksValid('no-at-sign'), false);
  });
});
