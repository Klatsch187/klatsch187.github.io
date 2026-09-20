import test from 'node:test';
import assert from 'node:assert/strict';
import { createBestScore } from '../src/games/best-score.js';

function storageForTest(t, storage) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
}

test('blocked storage reads and writes still allow scores during a visit', (t) => {
  storageForTest(t, { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } });
  const score = createBestScore('test');
  assert.equal(score.get(), null);
  assert.equal(score.record(250), true);
  assert.equal(score.record(300), false);
  assert.equal(score.record(200), true);
  assert.equal(score.get(), 200);
});

test('saved best score is retained until improved and invalid scores are ignored', (t) => {
  const saved = new Map([['test', '8']]);
  storageForTest(t, { getItem: (key) => saved.get(key), setItem: (key, value) => saved.set(key, value) });
  const score = createBestScore('test');
  for (const value of [0, -1, NaN, Infinity, 9]) assert.equal(score.record(value), false);
  assert.equal(score.get(), 8);
  assert.equal(score.record(7), true);
  assert.equal(saved.get('test'), '7');
});
