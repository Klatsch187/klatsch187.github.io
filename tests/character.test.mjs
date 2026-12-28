import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { readFileSync, statSync } from 'node:fs';
import { LIFTS, TRICKS, ahead, crowds, gym, hours, markAt, people, plates, ridge, single, stronger, today } from '../src/lib/character.js';
import { decodeFigure } from '../src/lib/figure-data.js';
import { cells, steps } from '../scripts/make-field.mjs';

const file = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => JSON.parse(readFileSync(file(path), 'utf8'));
const field = read('src/data/field.json'), strength = read('src/data/strength.json'), config = read('src/data/ironman-config.json');
const rising = (list) => list.every((v, i) => !i || v >= list[i - 1]);

test('the finishers are a real crowd: 101 times per leg, from fast to slow', () => {
  assert.ok(field.finishers > 100 && field.years[0] < field.years[1]);
  assert.deepEqual(Object.keys(field.times), ['swim', 'bike', 'run', 'finish']);
  for (const times of Object.values(field.times)) assert.ok(times.length === 101 && rising(times) && times[0] > 1800);
  assert.ok(field.times.finish[50] > field.times.swim[50] + field.times.bike[50]);
});

test('a level is the share of finishers who are slower', () => {
  const { finish } = field.times;
  assert.equal(ahead(finish[0] - 1, finish), 100);
  assert.equal(ahead(finish[100] + 1, finish), 0);
  assert.ok(Math.abs(ahead(finish[50], finish) - 50) < 1e-9);
  assert.ok(ahead(finish[30] - 5, finish) > ahead(finish[30] + 5, finish));
});

test('the levels use the same sum as the race calculator', () => {
  const newest = { swim: { km: 1, seconds: 1200 }, bike: { km: 30, seconds: 3600 }, run: { km: 10, seconds: 3600 } };
  const times = today(newest, config), d = config.raceDistanceKm, slower = config.model.paceFactors;
  assert.ok(Math.abs(times.bike - (d.bike / 30) * 3600 * (slower.bike ?? 1)) < 1e-6);
  assert.ok(Math.abs(times.run - d.run * 360 * (slower.run ?? 1)) < 1e-6);
  assert.ok(times.finish >= times.swim + times.bike + times.run);
  assert.deepEqual(today({ ...newest, run: undefined }, config), { swim: times.swim, bike: times.bike, run: null, finish: null });
});

test('strength is measured against all groups together, larger groups count more', () => {
  const one = [[1000, 80, 100, 120, 138]], two = [[900, 80, 100, 120, 138], [100, 40, 50, 60, 69]];
  assert.ok(Math.abs(stronger(100, one) - 50) < 0.01 && Math.abs(stronger(80, one) - 25) < 0.1);
  assert.ok(Math.abs(stronger(100, two) - 55) < 0.1); // half of 900 and all of 100
  for (const share of [10, 25, 50, 90]) assert.ok(Math.abs(stronger(markAt(share, two), two) - share) < 0.01);
  for (const crowd of Object.values(crowds(strength))) {
    assert.ok(people(crowd) > 200000);
    for (const [, ...marks] of crowd) assert.ok(marks.length === 4 && rising(marks));
  }
});

test('sets are turned into the weight for once, and dumbbells count together', () => {
  assert.equal(single({ kg: 120, reps: 1 }), 120);
  assert.equal(single({ kg: 120, reps: 5 }), 140);
  assert.equal(single({ kg: 60, reps: 5, dumbbells: true }), 140);
});

test('only the extra weight counts for pull-ups, so no body weight is needed', () => {
  // The middle of the 83 kg class pulls 1.27 times its own weight once: about 22 kg extra.
  const crowd = crowds(strength);
  assert.ok(Math.abs(crowd.pullups[3][2] - (105 - 105 / 1.27)) < 1e-9);
  const book = { squat: [{ date: '2027-01-05', kg: 90, reps: 5, sets: 3 }, { date: '2027-02-05', kg: 80, reps: 5, sets: 3 }], pullups: [{ date: '2027-01-05', kg: 25, reps: 1 }], bench: [] };
  const { list, level, date } = gym(book, crowd);
  assert.deepEqual(list.map((l) => l.id), ['squat', 'pullups']); // without a number, an exercise isn't shown
  assert.equal(list[0].max, 93); // the newest line counts, also when I got weaker
  assert.ok(list[1].level > 50 && list[1].level < 75);
  assert.equal(level, Math.round((list[0].level + list[1].level) / 2));
  assert.equal(date, '2027-02-05');
  assert.deepEqual(gym({}, crowd), { list: [], level: null, date: null });
});

test('my gym numbers are complete, and nothing else is in the file', () => {
  const { _README, ...book } = read('src/data/gym.json');
  for (const [id, sets] of Object.entries(book)) {
    assert.ok(LIFTS[id], `unknown exercise ${id}`);
    assert.ok(rising(sets.map((s) => s.date)), `${id}: the newest line goes last`);
    for (const { date, kg, reps, sets: times, dumbbells, ...rest } of sets) {
      assert.match(date, /^20\d\d-\d\d-\d\d$/);
      assert.ok(kg > 0 && kg < 400 && Number.isInteger(times) && times > 0);
      assert.ok(Number.isInteger(reps) && reps > 0 && reps <= 12, 'more than 12 repetitions say little about one');
      assert.ok(id !== 'pullups' || reps === 1, 'extra weight for several pull-ups would need my body weight');
      assert.ok([undefined, true].includes(dumbbells));
      assert.deepEqual(rest, {});
    }
  }
  const quests = read('src/data/side-quests.json');
  for (const name of TRICKS) assert.ok([...quests.done, ...quests.open].includes(name), `${name} is no side quest`);
});

test('mountain, axis and plates', () => {
  const line = ridge(field.times.finish, [62000, 30000]);
  assert.equal(Math.max(...line.map(([, y]) => y)), 1);
  assert.ok(line[0][1] < 0.1 && line.at(-1)[1] < 0.2);
  assert.deepEqual(hours([7300, 3500], 1800), [7200, 5400, 3600]);
  assert.deepEqual(plates(50), [25, 25]);
  assert.deepEqual(plates(28.75), [25, 2.5, 1.25]);
  assert.deepEqual(plates(0), []);
});

test('the results file is read field by field', () => {
  assert.deepEqual(cells('1,"a, ""b""",,x'), ['1', 'a, "b"', '', 'x']);
  assert.deepEqual(steps([5, 1, 3]).filter((_, i) => i % 25 === 0), [1, 2, 3, 4, 5]);
});

test('the athlete can be unpacked and has every bone the movements need', () => {
  const path = file('public/models/athlete.bin'), figure = decodeFigure(new Uint8Array(inflateSync(readFileSync(path))));
  const n = figure.position.length / 3, names = figure.bones.map((b) => b.name);
  assert.ok(statSync(path).size < 260000);
  assert.ok(figure.index.every((i) => i < n));
  assert.ok(figure.bone.every((b) => b < names.length));
  for (const name of ['hips', 'spine', 'chest', 'neck', 'head', 'bike', 'crank', 'wheelF', 'wheelB', 'bell', ...['cla', 'arm', 'fore', 'hand', 'leg', 'shin', 'foot'].flatMap((b) => [`${b}L`, `${b}R`])]) assert.ok(names.includes(name), name);
  let top = 0;
  for (let i = 0; i < n; i++) {
    assert.equal(figure.weight[i * 3] + figure.weight[i * 3 + 1] + figure.weight[i * 3 + 2], 255);
    assert.ok(Math.abs(Math.hypot(figure.normal[i * 3], figure.normal[i * 3 + 1], figure.normal[i * 3 + 2]) - 1) < 1e-5);
    if (names[figure.bone[i * 3]] === 'head') top = Math.max(top, figure.position[i * 3 + 1]);
  }
  assert.ok(top > 1.75 && top < 1.9);
  for (const part of ['swim', 'bike', 'run', 'strength']) assert.ok(figure.reach[part][0] < figure.reach[part][1]);
});
