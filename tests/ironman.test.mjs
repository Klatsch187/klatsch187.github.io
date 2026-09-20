import test from 'node:test';
import assert from 'node:assert/strict';
import { disciplineSpeeds, formatHM, projectFinish, goalProgress, projectionTrend } from '../src/lib/ironman.js';
import { mondayOf, isoDate, raceCountdown } from '../src/lib/training-dates.js';

const config = {
  goalFinish: '12:00:00',
  raceDistanceKm: { swim: 3, bike: 180, run: 40 },
  model: { paceFactors: { swim: 1, bike: 1, run: 1.25 }, transitionMinutes: 10, paceWindowWeeks: 2 },
};

test('compact times carry rounded minutes into the next hour', () => {
  assert.equal(formatHM(11 * 3600 + 59 * 60 + 45), '12:00');
  assert.equal(formatHM(3599), '1:00');
  assert.equal(formatHM(0), '0:00');
});

test('pace ignores missing distance and invalid values', () => {
  const weeks = [
    { hours: { swim: 2, bike: 2, run: 1 }, distanceKm: { swim: 6, bike: 60, run: 10 } },
    { hours: { swim: 4, bike: 1, run: -1 }, distanceKm: { bike: NaN, run: 10 } },
  ];
  assert.deepEqual(disciplineSpeeds(weeks, 2), { swim: 3, bike: 30, run: 10 });
  assert.deepEqual(disciplineSpeeds(weeks, 1), { swim: null, bike: null, run: null });
});

test('time-only workouts do not dilute pace when mixed into an imported week', () => {
  assert.equal(disciplineSpeeds([{ hours: { run: 2 }, paceHours: { run: 1 }, distanceKm: { run: 10 } }], 1).run, 10);
});

test('race legs include configured pace adjustments and transitions', () => {
  const result = projectFinish({ swim: 3, bike: 30, run: 10 }, config);
  assert.equal(result.total, 12 * 3600 + 600);
  assert.equal(result.legs.run, 5 * 3600);
  assert.equal(result.legs.T1 + result.legs.T2, 600);
});

test('missing or non-finite race inputs cannot produce misleading projections', () => {
  for (const speed of [0, -1, null, NaN, Infinity]) {
    assert.equal(projectFinish({ swim: speed, bike: 30, run: 10 }, config), null);
  }
  assert.equal(projectFinish({ swim: 3, bike: 30, run: 10 }, { ...config, raceDistanceKm: { ...config.raceDistanceKm, run: -1 } }), null);
});

test('trend does not invent a finish without all three disciplines', () => {
  const trend = projectionTrend([{ weekStart: '2026-09-14', hours: { run: 1 }, distanceKm: { run: 10 } }], config);
  assert.equal(trend[0].finishSeconds, null);
});

test('progress handles missing baselines, regression and reaching the goal', () => {
  assert.equal(goalProgress(null, 13 * 3600, 12 * 3600), 0);
  assert.equal(goalProgress(14 * 3600, 15 * 3600, 12 * 3600), 0);
  assert.equal(goalProgress(14 * 3600, 13 * 3600, 12 * 3600), 50);
  assert.equal(goalProgress(14 * 3600, 11 * 3600, 12 * 3600), 100);
});

test('Monday week labels remain Mondays across timezone offsets and year boundaries', () => {
  assert.equal(isoDate(mondayOf('2026-09-20T12:00:00Z')), '2026-09-14');
  assert.equal(isoDate(mondayOf('2026-09-14T02:00:00+02:00')), '2026-09-14');
  assert.equal(isoDate(mondayOf('2026-01-01T12:00:00Z')), '2025-12-29');
});

test('countdown uses local calendar days and does not imply a completed race', () => {
  assert.equal(raceCountdown('2026-09-06', new Date(2026, 8, 5, 23, 59)), '1 day to');
  assert.equal(raceCountdown('2026-09-06', new Date(2026, 8, 6, 23, 59)), 'Today is the scheduled race day:');
  assert.equal(raceCountdown('2026-09-06', new Date(2026, 8, 20)), 'Scheduled race date has passed:');
  assert.equal(raceCountdown(undefined), 'Race date to be confirmed:');
});
