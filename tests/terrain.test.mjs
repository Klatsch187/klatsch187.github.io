import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildGround, buildTrail, heightAt } from '../src/lib/terrain.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const run = read('../src/data/workouts.json').workouts.filter((w) => w.sport === 'run' && w.trace.alt).sort((a, b) => a.km - b.km).at(-1);

test('the homepage trail has the elevation the watch recorded', () => {
  const trail = buildTrail(run.trace);
  assert.ok(Math.abs(trail.at(-1).km - run.trace.km.at(-1)) < 1e-9);
  const recorded = run.trace.alt.filter((a) => a !== null);
  assert.ok(Math.abs(Math.max(...trail.map((p) => p.alt)) - Math.max(...recorded)) < 1.5);
  assert.ok(Math.abs(Math.min(...trail.map((p) => p.alt)) - Math.min(...recorded)) < 1.5);
  // Somewhere in the middle: the point at km 10 has the altitude of km 10.
  const point = trail.reduce((a, b) => (Math.abs(b.km - 10) < Math.abs(a.km - 10) ? b : a));
  const i = run.trace.km.findIndex((k) => k >= point.km);
  assert.ok(Math.abs(point.alt - run.trace.alt[i]) < 4);
});

test('the ground meets the trail, so it neither floats nor sinks', () => {
  const trail = buildTrail(run.trace);
  const ground = buildGround(trail, 210, 270);
  for (const p of trail) assert.ok(Math.abs(p.y - heightAt(ground, p.x, p.z)) < 1.2);
});

test('every visited country has a known code, and every place a position', () => {
  const { visited, home } = read('../src/data/countries-visited.json');
  const known = new Set(read('../node_modules/world-countries/dist/countries.json').map((c) => c.cca3));
  assert.ok(Number.isFinite(home.lat) && Number.isFinite(home.lng));
  for (const c of visited) {
    assert.ok(known.has(c.code), c.code);
    for (const p of c.places ?? []) assert.ok(Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180, p.name);
    for (const v of c.visits ?? []) assert.ok(Number.isInteger(v.year), c.code);
  }
  assert.equal(new Set(visited.map((c) => c.code)).size, visited.length);
});
