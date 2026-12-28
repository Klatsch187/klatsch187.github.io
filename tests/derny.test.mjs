import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, pick, readLog, README } from '../scripts/derny.mjs';
import { believable } from '../scripts/derny-heart.mjs';
import { fadeFrom, ironman } from '../scripts/derny-race.mjs';

const NOW = Date.parse('2026-12-30T11:00:00Z');
const SECRET = 'SECRET';

/** A made-up log in Derny's format. Everything that must stay private is SECRET or a number that appears nowhere else. */
function log() {
  const ride = (id, startedAt, extra = {}) => ({
    ride: {
      id, startedAt: Date.parse(startedAt), name: 'Threshold 3 x 10', workoutId: null, workoutText: SECRET, ftp: 211, maxHr: 197, weight: 71.37, demo: false,
      laps: [{ name: SECRET, zone: 4, start: 0, end: 60, target: 200, power: 201, cadence: 93, heart: 151 }], pauses: [{ at: 100, ms: 98765 }],
      summary: { seconds: 3600, power: 171, maxPower: 611, np: 187, intensity: 0.886, load: 61, kj: 616, kcal: 643, distance: 31987, cadence: 93, heart: 149, maxHeart: 171, powerZones: [1], heartZones: [1], peaks: { 60: 299 }, onTarget: 0.97, drift: 3.3, recovery: 37, zone: 4, trace: [1], evidence: { top: 171 } },
      effort: 7, note: SECRET, updatedAt: 1798000000001, ...extra,
    },
    data: { id, streams: { power: Array(3600).fill(171), target: Array(3600).fill(173), cadence: Array(3600).fill(93), heart: Array(3600).fill(149) }, rr: [823], rrCount: [1] },
  });
  const session = (id, date, sport, name, extra = {}) => ({ id, date, sport, name, role: 'x', minutes: 60, load: 50, effort: 6, zone: 3, easy: 20, why: SECRET, text: SECRET, steps: [SECRET], ...extra });
  return {
    profile: {
      ftp: 211, weight: 71.37, maxHr: 197, restingHr: 43, cadence: 93, set: true, updatedAt: 1798000000001,
      ftpHistory: [{ date: '2026-12-01', ftp: 205, at: 1 }, { date: '2026-12-20', ftp: 209, at: 2, by: 'rides', ride: 'r1', from: 205 }, { date: '2026-12-20', ftp: 211, at: 3 }],
      race: { position: 'bars', run10k: 3181, swim400: 523, goals: { ironman: 41234 } },
    },
    plan: {
      id: 'p', input: { goal: 'ironman', date: '2027-07-04', event: SECRET, hours: 6, longRide: 100 }, updatedAt: 1,
      sessions: [
        session('s1', '2026-12-28', 'bike', 'Threshold 3 x 10'), session('s2', '2026-12-29', 'swim', 'Swim 8 x 100\u00a0m'),
        session('s3', '2026-12-31', 'run', `Run with ${SECRET}`), session('s4', '2027-01-01', 'strength', 'Leg day', { skipped: true }), session('s5', '2027-01-04', 'race', SECRET),
      ],
    },
    activities: [
      { id: 'a1', date: '2026-12-29', sport: 'swim', name: SECRET, minutes: 45, effort: 5, load: 40, sessionId: 's2', updatedAt: 1 },
      { id: 'a2', date: '2026-12-22', sport: 'strength', name: SECRET, minutes: 60, effort: 7, load: 30, updatedAt: 1 },
      { id: 'a3', date: '2026-12-22', sport: 'run', name: SECRET, minutes: 600, effort: 7, load: 900, updatedAt: 1, deleted: true },
    ],
    rides: [
      ride('r1', '2026-12-20T09:00:00Z'), ride('r2', '2026-12-27T23:30:00Z', { workoutId: 'plan:s1', name: `Ride with ${SECRET}` }),
      ride('demo', '2026-12-29T10:00:00Z', { demo: true }), ride('gone', '2026-12-29T11:00:00Z', { deleted: true }),
    ],
    body: [{ date: '2026-12-29', weight: 71.37, restingHr: 43, hrv: 87.5, sleep: 6.35 }],
  };
}

/** Every key and every value, wherever it is. */
const walk = (v, keys = new Set(), values = new Set()) => {
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (!Array.isArray(v)) keys.add(k); walk(x, keys, values); }
  else values.add(v);
  return { keys, values };
};

test('nothing private gets from the training log to the website', () => {
  const out = pick(log(), NOW);
  assert.ok(!JSON.stringify(out).includes(SECRET), 'typed-in text');
  const { keys, values } = walk(out);
  assert.deepEqual([...keys].sort(), ['_README', 'avgHr', 'avgWatt', 'bike', 'date', 'done', 'finishMinutes', 'ftp', 'hours', 'hr', 'id', 'load', 'maxHr', 'minutes', 'name', 'plan', 'ride', 'run', 'seconds', 'sessions', 'sport', 'swim', 't', 'trace', 'updated', 'watt', 'weekStart', 'weeks']);
  // weight, W/kg, resting and maximum heart rate, HRV, sleep, beats, distance (made from the weight), times over 10 km and 400 m, time of day
  for (const secret of [71.37, 71.4, 71, +(211 / 71.37).toFixed(2), 43, 197, 87.5, 6.35, 823, 31987, 32, 3181, 523, 41234, 93, 1798000000001]) assert.ok(!values.has(secret), `found ${secret}`);
  assert.doesNotMatch(JSON.stringify(out), /\d\d:\d\d/);
});

test('one extra field or one odd value anywhere stops everything', () => {
  const good = pick(log(), NOW);
  assert.equal(check(good), good);
  /** Every object in the data, so that a new field is tried in all of them. */
  const spots = (v, path = []) => (v && typeof v === 'object' ? [...(Array.isArray(v) ? [] : [path]), ...Object.entries(v).flatMap(([k, x]) => spots(x, [...path, k]))] : []);
  const all = spots(good);
  assert.ok(all.length > 10);
  for (const path of all) {
    for (const extra of ['weight', 'restingHr', 'hrv', 'sleep', 'note', 'constructor']) {
      const bad = structuredClone(good);
      Object.defineProperty(path.reduce((o, k) => o[k], bad), extra, { value: 1, enumerable: true });
      assert.throws(() => check(bad), /Not meant/, `${path.join('.')}.${extra}`);
    }
  }
  for (const change of [(d) => { d.plan.sessions[0].name = 'Dinner'; }, (d) => { d.ride.name = 71; }, (d) => { d.finishMinutes = 823; }, (d) => { d.ride.id = 'trainer-with-somebody'; }, (d) => { d.ftp[0].date = '2026-12-01T18:30'; }, (d) => { d.ride.trace.hr[0] = 'x'; }, (d) => { d._README = 'x'; }, (d) => { delete d.updated; }]) {
    const bad = structuredClone(good);
    change(bad);
    assert.throws(() => check(bad), /Not meant/);
  }
});

test('the file on the website holds nothing but the public numbers', () => {
  const data = JSON.parse(readFileSync(new URL('../src/data/derny.json', import.meta.url), 'utf8'));
  if (data.updated === null) assert.deepEqual(data, { _README: README, updated: null, ftp: [], weeks: [], plan: null, ride: null, finishMinutes: null });
  else check(data);
});

test('the numbers are the right ones', () => {
  const out = pick(log(), NOW);
  assert.equal(out.updated, '2026-12-30');
  assert.deepEqual(out.ftp, [{ date: '2026-12-01', watt: 205 }, { date: '2026-12-20', watt: 211 }]);
  // Half past eleven at night in UTC is already Monday in Zurich. Strength counts as load, not as hours.
  assert.deepEqual(out.weeks, [
    { weekStart: '2026-12-14', hours: { swim: 0, bike: 1, run: 0 }, load: 61 },
    { weekStart: '2026-12-21', hours: { swim: 0, bike: 0, run: 0 }, load: 30 },
    { weekStart: '2026-12-28', hours: { swim: 0.75, bike: 1, run: 0 }, load: 101 },
  ]);
  assert.deepEqual(out.plan.sessions.map((s) => [s.name, s.done]), [['Threshold 3 x 10', true], ['Swim 8 x 100 m', true], ['Run', false]]);
  assert.equal(out.ride.id, 'trainer-2026-12-28');
  assert.equal(out.ride.name, 'Ride');
  assert.equal(out.ride.trace.t.length, 300);
  assert.equal(out.ride.trace.t.at(-1), 3600);
  assert.deepEqual([out.ride.trace.watt[5], out.ride.trace.hr[5]], [171, 149]);
});

test('a heart rate that is the cadence stays out, and good ones stay in', () => {
  const lazy = log();
  const { ride, data } = lazy.rides[1];
  // Ten minutes each at 120 and 200 W. The heart follows with a delay, from 120 to 160 bpm.
  let bpm = 100;
  data.streams.power = Array.from({ length: 3600 }, (_, i) => (Math.floor(i / 600) % 2 ? 200 : 120));
  data.streams.heart = data.streams.power.map((w) => Math.round((bpm += (w / 2 + 60 - bpm) / 45)));
  assert.equal(believable(data.streams, ride.pauses).lost, 0);
  const right = pick(lazy, NOW).ride;
  assert.ok(right.trace.hr.every((h) => h !== null));
  data.streams.heart.fill(93, 2000, 2400);
  ride.summary.heart = 111;
  const out = pick(lazy, NOW).ride;
  const inside = out.trace.hr.filter((_, i) => out.trace.t[i] > 2010 && out.trace.t[i] <= 2400);
  assert.ok(inside.length > 30 && inside.every((h) => h === null));
  assert.ok(out.trace.hr.filter((h) => h === null).length <= inside.length + 5);
  assert.ok(Math.abs(out.avgHr - right.avgHr) < 5, `${out.avgHr} bpm instead of ${right.avgHr}`);
  assert.equal(out.maxHr, right.maxHr);
  data.streams.heart = Array(3600).fill(null);
  assert.deepEqual([pick(lazy, NOW).ride.avgHr, pick(lazy, NOW).ride.maxHr], [null, null]);
});

test('the finish time is the one Derny shows, to 5 minutes, and missing without a run and a swim', () => {
  // Seconds from Derny's own predict(), version 1.8.0.
  const rider = { ftp: 213, kg: 71.3, position: 'bars', run10k: 3180, swim400: 520, fade: fadeFrom(100, 6) };
  assert.ok(Math.abs(ironman(rider) - 49133.7) < 0.1);
  assert.ok(Math.abs(ironman(rider, { km: 178, climb: 2100 }) - 52123.69) < 0.1);
  assert.ok(Math.abs(ironman({ ftp: 170, kg: 60, position: 'tt', run10k: 3900, swim400: 700, fade: fadeFrom(0, 0) }) - 55220.96) < 0.1);
  assert.equal(pick(log(), NOW).finishMinutes % 5, 0);
  const without = log();
  delete without.profile.race.swim400;
  assert.equal(pick(without, NOW).finishMinutes, null);
});

test('reads the files of the log, but never the one with the health data', () => {
  const folder = mkdtempSync(join(tmpdir(), 'derny-'));
  try {
    const { profile, plan, activities, rides } = log();
    const write = (path, data) => writeFileSync(join(folder, path), typeof data === 'string' ? data : JSON.stringify({ version: 1, ...data }));
    mkdirSync(join(folder, 'rides/2026'), { recursive: true });
    write('profile.json', { profile: [profile] });
    write('plan.json', { plan: [plan] });
    write('activities.json', { activities });
    write('body.json', 'This would fail to parse');
    rides.forEach((r, i) => write(`rides/2026/2026-12-2${i}-${r.ride.id}.json`, r));
    assert.deepEqual(pick(readLog(folder), NOW), pick(log(), NOW));
    assert.equal(pick({ profile, rides: [] }, NOW).ride, null);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
