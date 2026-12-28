import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createLock, isLocked, lockFilm, openFilm, openLock } from '../src/lib/film-lock.js';

const at = (path) => new URL(path, import.meta.url);

test('only the password opens a film', async () => {
  const lock = await createLock('four words and Zürich', 1000);
  const film = await lockFilm('abcdefghijk', lock);
  assert.ok(isLocked(film));
  assert.ok(!JSON.stringify([lock, film]).includes('abcdefghijk'));
  assert.equal(await openLock('four words and Zurich', lock), null);
  assert.equal(await openFilm(film, await openLock(' four words and Zürich ', lock)), 'abcdefghijk');
  const other = await createLock('another password', 1000);
  await assert.rejects(openFilm(film, await openLock('another password', other)));
});

test('the published lock is slow to guess, and no trip names a film in the open', () => {
  assert.ok(JSON.parse(readFileSync(at('../src/data/film-lock.json'), 'utf8')).rounds >= 600_000);
  for (const file of readdirSync(at('../src/content/trips'))) {
    const text = readFileSync(at(`../src/content/trips/${file}`), 'utf8');
    for (const [address] of text.matchAll(/\S*(?:youtube(?:-nocookie)?\.com|youtu\.be)\/\S*/g)) assert.ok(address.endsWith('...'), `${file}: run npm run lock:films before you commit`);
  }
});
