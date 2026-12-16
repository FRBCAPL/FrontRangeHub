import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVegasPhotos, vegasPhotoStoragePath } from './usaplVegasPhotos.js';

describe('vegas winner photos', () => {
  it('keeps http pictures and drops anything else', () => {
    const photos = normalizeVegasPhotos([
      { url: ' https://cdn.example/a.jpg ', caption: '  Home team  ' },
      { url: 'javascript:alert(1)', caption: 'nope' },
      { url: '', caption: 'missing' },
      { url: 'http://cdn.example/b.jpg', caption: '' },
    ]);
    assert.deepEqual(photos, [
      { url: 'https://cdn.example/a.jpg', caption: 'Home team' },
      { url: 'http://cdn.example/b.jpg', caption: '' },
    ]);
  });

  it('stops at six pictures', () => {
    const photos = normalizeVegasPhotos(
      Array.from({ length: 8 }, (_, index) => ({ url: `https://cdn.example/${index}.jpg` }))
    );
    assert.equal(photos.length, 6);
  });

  it('reads only vegas-cup files from the public bucket', () => {
    const url = 'https://example.supabase.co/storage/v1/object/public/usapl-public/vegas-cup/2026/team.jpg';
    assert.equal(vegasPhotoStoragePath(url), 'vegas-cup/2026/team.jpg');
    assert.equal(vegasPhotoStoragePath('https://example.com/other.jpg'), '');
    assert.equal(
      vegasPhotoStoragePath('https://example.supabase.co/storage/v1/object/public/usapl-public/schedules/a.jpg'),
      ''
    );
  });
});
