import test from 'node:test';
import assert from 'node:assert/strict';
import { filmLength, isTall, youtubeId } from '../src/lib/youtube.js';

test('every address YouTube hands out leads to the same film', () => {
  for (const url of [
    'https://www.youtube.com/watch?v=xxxxxxxxxxx',
    'https://youtube.com/watch?app=desktop&v=xxxxxxxxxxx&t=12s',
    'https://m.youtube.com/watch?v=xxxxxxxxxxx',
    'https://youtu.be/xxxxxxxxxxx?si=abc',
    'youtu.be/xxxxxxxxxxx',
    'https://www.youtube.com/shorts/xxxxxxxxxxx',
    'https://www.youtube.com/live/xxxxxxxxxxx?feature=share',
    'https://www.youtube-nocookie.com/embed/xxxxxxxxxxx',
  ]) assert.equal(youtubeId(url), 'xxxxxxxxxxx', url);
});

test('anything else is no film', () => {
  for (const url of ['', undefined, 'https://www.youtube.com/@jumboyz-', 'https://www.youtube.com/watch?v=short', 'https://www.youtube.com/watch?v=xxxxxxxxxxxQQ', 'https://example.com/watch?v=xxxxxxxxxxx'])
    assert.equal(youtubeId(url), null, String(url));
});

test('shorts stand upright, lengths survive YAML', () => {
  assert.ok(isTall('https://www.youtube.com/shorts/xxxxxxxxxxx'));
  assert.ok(!isTall('https://youtu.be/xxxxxxxxxxx'));
  assert.deepEqual([411, 60, 9, '6:51', undefined].map(filmLength), ['6:51', '1:00', '0:09', '6:51', undefined]);
});
