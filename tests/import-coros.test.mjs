import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aggregate, mergeWorkouts, workoutTrace } from '../scripts/import-coros.mjs';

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

// ---- replayable workouts --------------------------------------------------------

const START = Date.parse('2026-06-07T16:14:22Z');
const session = { start_time: new Date(START), total_distance: 1000, total_timer_time: 300, avg_heart_rate: 150, max_heart_rate: 170, total_ascent: 12, start_position_lat: 47.1, start_position_long: 8.1 };
const record = (t, extra = {}) => ({ timestamp: new Date(START + t * 1000), distance: t * 3.3, heart_rate: 140, altitude: 420, speed: 12, position_lat: 47.1234, position_long: 8.5678, ...extra });

test('a published workout never contains a position or a time of day', () => {
  const trace = workoutTrace('run', session, Array.from({ length: 300 }, (_, t) => record(t)));
  const text = JSON.stringify(trace);
  assert.doesNotMatch(text, /lat|lon|lng|position|47\.1|8\.5/i);
  assert.doesNotMatch(text, /T\d\d:|16:14/);
  assert.deepEqual(Object.keys(trace.trace).sort(), ['alt', 'hr', 'km', 'kmh', 't']);
  assert.equal(trace.date, '2026-06-07');
});

test('the committed workouts contain no location either', () => {
  const text = readFileSync(new URL('../src/data/workouts.json', import.meta.url), 'utf8');
  assert.doesNotMatch(text, /"[^"]*(lat|lon|lng|position|gps)[^"]*"\s*:/i);
  assert.doesNotMatch(text, /\d\d:\d\d/);
  const allowed = new Set(['id', 'sport', 'date', 'km', 'seconds', 'ascent', 'avgHr', 'maxHr', 'pool', 'lengths', 'trace']);
  for (const workout of JSON.parse(text).workouts) {
    for (const key of Object.keys(workout)) assert.ok(allowed.has(key), `unexpected field: ${key}`);
  }
});

test('a paused watch does not stretch the clock of a run', () => {
  const rows = [...Array.from({ length: 60 }, (_, t) => record(t)), ...Array.from({ length: 60 }, (_, t) => record(t + 500, { distance: (t + 60) * 3.3 }))];
  const trace = workoutTrace('run', session, rows, [], 40);
  assert.equal(trace.trace.t.at(-1), 119);
  assert.ok(trace.trace.t.every((t, i, all) => i === 0 || t >= all[i - 1]));
});

test('rests in the pool stay visible, and only swum lengths count', () => {
  const at = (t) => new Date(START + t * 1000);
  const lengths = [
    { length_type: 'active', start_time: at(0), total_timer_time: 38 },
    { length_type: 'idle', start_time: at(38), total_timer_time: 60 },
    { length_type: 'active', start_time: at(98), total_timer_time: 40 },
  ];
  const trace = workoutTrace('swim', { ...session, pool_length: 25 }, Array.from({ length: 140 }, (_, t) => record(t, { altitude: undefined })), lengths);
  assert.deepEqual(trace.lengths, [[0, 38], [98, 40]]);
  assert.equal(trace.trace.alt, undefined);
});

test('importing the same workout again replaces it instead of adding it twice', () => {
  const merged = mergeWorkouts([{ id: 'run-1', date: '2026-01-02', km: 5 }], [{ id: 'run-1', date: '2026-01-02', km: 6 }, { id: 'bike-1', date: '2026-01-01', km: 9 }]);
  assert.deepEqual(merged.map((w) => [w.id, w.km]), [['bike-1', 9], ['run-1', 6]]);
});
