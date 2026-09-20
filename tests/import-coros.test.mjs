import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregate } from '../scripts/import-coros.mjs';

const now = new Date('2026-09-20T12:00:00Z');
const config = { lookbackWeeks: 2, targets: { maxHr: 190 } };
const workout = { bucket: 'run', start: '2026-09-15T12:00:00Z', sec: 3600, dist: 10000, hr: 150 };

test('duplicate exports count once, but distinct sessions count separately', () => {
  const result = aggregate([workout, { ...workout }, { ...workout, start: '2026-09-16T12:00:00Z' }], config, now);
  assert.equal(result.totals.sessions, 2);
  assert.equal(result.totals.movingHours, 2);
  assert.equal(result.totals.distanceKm.run, 20);
  assert.deepEqual(result.weeks.map((week) => week.weekStart), ['2026-09-07', '2026-09-14']);
  assert.equal(result.weeks[1].avgHr, 150);
});

test('invalid, future, and out-of-window workouts cannot contaminate an import', () => {
  const variants = [
    { start: 'bad date' }, { start: null }, { start: '2025-01-01' }, { start: '2026-09-21' },
    { sec: -5 }, { sec: 0 }, { sec: Infinity }, { dist: -1 }, { dist: NaN }, { bucket: 'walking' },
  ];
  const result = aggregate(variants.map((variant) => ({ ...workout, ...variant })), config, now);
  assert.equal(result.totals.sessions, 0);
  assert.equal(result.totals.movingHours, 0);
});

test('time-only workouts still contribute volume without skewing the pace duration', () => {
  const result = aggregate([workout, { ...workout, start: '2026-09-16T12:00:00Z', dist: 0 }], config, now);
  assert.equal(result.weeks[1].hours.run, 2);
  assert.equal(result.weeks[1].paceHours.run, 1);
  assert.equal(result.weeks[1].distanceKm.run, 10);
});

test('invalid lookback settings fail clearly rather than silently erasing data', () => {
  assert.throws(() => aggregate([workout], { lookbackWeeks: 0 }, now), /lookbackWeeks/);
  assert.throws(() => aggregate([workout], { lookbackWeeks: 1.5 }, now), /lookbackWeeks/);
  assert.throws(() => aggregate([workout], { targets: { maxHr: 0 } }, now), /maxHr/);
});
