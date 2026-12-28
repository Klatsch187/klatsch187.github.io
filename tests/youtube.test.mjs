import test from 'node:test';
import assert from 'node:assert/strict';
import { filmLength, isTall, youtubeId } from '../src/lib/youtube.js';

test('every address YouTube hands out leads to the same film', () => {
  for (const url of [
    'https://www.youtube.com/watch?v=abcdefghijk',
    'https://youtube.com/watch?app=desktop&v=abcdefghijk&t=12s',
    'https://m.youtube.com/watch?v=abcdefghijk',
    'https://youtu.be/abcdefghijk?si=abc',
    'youtu.be/abcdefghijk',
    'https://www.youtube.com/shorts/abcdefghijk',
    'https://www.youtube.com/live/abcdefghijk?feature=share',
    'https://www.youtube-nocookie.com/embed/abcdefghijk',
  ]) assert.equal(youtubeId(url), 'abcdefghijk', url);
});

test('anything else is no film', () => {
  for (const url of ['', undefined, 'https://www.youtube.com/@jumboyz-', 'https://www.youtube.com/watch?v=short', 'https://www.youtube.com/watch?v=abcdefghijkQQ', 'https://example.com/watch?v=abcdefghijk'])
    assert.equal(youtubeId(url), null, String(url));
});

test('shorts stand upright, lengths survive YAML', () => {
  assert.ok(isTall('https://www.youtube.com/shorts/abcdefghijk'));
  assert.ok(!isTall('https://youtu.be/abcdefghijk'));
  assert.deepEqual([411, 60, 9, '6:51', undefined].map(filmLength), ['6:51', '1:00', '0:09', '6:51', undefined]);
});
