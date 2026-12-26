import test from 'node:test';
import assert from 'node:assert/strict';
import { race, speedNeeded, startingSpeeds } from '../src/lib/race.js';
import { daysUntil } from '../src/lib/training-dates.js';

const distances = { swim: 3.86, bike: 180, run: 42.2 };
const speeds = { swim: 2.4, bike: 25, run: 8.4 };
const GOAL = 12 * 3600;

test('the finish time is the sum of the legs and the changing zones', () => {
  const now = race(speeds, distances, 8);
  const expected = (3.86 / 2.4 + 180 / 25 + 42.2 / 8.4) * 3600 + 480;
  assert.ok(Math.abs(now.total - expected) < 1e-6);
});

test('racing at the speed a leg needs lands exactly on the goal', () => {
  for (const leg of ['bike', 'run']) {
    const needed = speedNeeded(leg, speeds, distances, 8, GOAL);
    assert.ok(Math.abs(race({ ...speeds, [leg]: needed }, distances, 8).total - GOAL) < 1e-6);
  }
});

test('a leg that cannot save enough on its own says so', () => {
  assert.equal(speedNeeded('swim', speeds, distances, 8, GOAL), null);
});

test('starting speeds use the newest workout and slow the run down for tired legs', () => {
  const start = startingSpeeds({ swim: { km: 1, seconds: 1500 }, bike: { km: 40, seconds: 5760 }, run: { km: 10, seconds: 3600 } }, { swim: 1, bike: 1, run: 1.25 });
  assert.deepEqual(start, { swim: 2.4, bike: 25, run: 8 });
  assert.equal(startingSpeeds({}, {}).swim, null);
});

test('days until the race count calendar days', () => {
  assert.equal(daysUntil('2027-07-04', new Date(2026, 11, 26, 23, 50)), 190);
  assert.equal(daysUntil('2027-07-04', new Date(2027, 6, 4, 8)), 0);
  assert.equal(daysUntil('2027-07-04', new Date(2027, 6, 5)), -1);
});
