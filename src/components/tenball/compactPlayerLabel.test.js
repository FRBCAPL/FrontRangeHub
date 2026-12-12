import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { compactPlayerLabels } from './compactPlayerLabel.js';

describe('compactPlayerLabels', () => {
  it('uses distinct last words for similar long prefixes', () => {
    const [a, b] = compactPlayerLabels('Phone Test Host', 'Phone Test Guest');
    assert.equal(a, 'Host');
    assert.equal(b, 'Guest');
  });

  it('disambiguates shared last names with first + initial', () => {
    const [a, b] = compactPlayerLabels('John Smith', 'Jane Smith');
    assert.equal(a, 'John S.');
    assert.equal(b, 'Jane S.');
  });

  it('keeps Computer distinct from a player', () => {
    const [a, b] = compactPlayerLabels('Alex', 'Computer');
    assert.ok(a);
    assert.ok(b);
    assert.notEqual(a.toLowerCase(), b.toLowerCase());
  });
});
