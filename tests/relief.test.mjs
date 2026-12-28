import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { decodeRelief, encodeRelief, handy, refine } from '../src/lib/relief-data.js';
import { findRoom, ringsOf } from '../src/lib/inset.js';
import { beside, outline } from '../src/lib/outline.js';
import { GRID, massif, summits } from '../src/lib/massif.js';
import { labels, unit } from '../src/lib/lake-thun.js';

const at = (path) => new URL(path, import.meta.url);
const read = (path) => JSON.parse(readFileSync(at(path), 'utf8'));
const { grids } = read('../src/data/relief.json');
const load = (code) => decodeRelief(inflateSync(readFileSync(at(`../public/relief/${code.toLowerCase()}.bin`))), grids[code]);
const world = read('../node_modules/world-countries/dist/countries.json');

test('every terrain file matches its entry and holds sensible heights', () => {
  for (const code of Object.keys(grids)) {
    const { height, water } = load(code);
    assert.ok(height.every((h) => h > -460 && h < 8900), code);
    assert.ok(water.every((w) => w >= 0 && w <= 1), code);
    assert.ok(grids[code].times >= 1 && grids[code].lines > 0, code);
  }
});

test('a country grid covers its outline on the page', () => {
  for (const { code } of read('../src/data/countries-visited.json').visited) {
    if (!existsSync(at(`../public/relief/${code.toLowerCase()}.bin`))) continue; // flat outline, which is fine
    const g = grids[code], [x, y, w, h] = outline(Number(world.find((c) => c.cca3 === code).ccn3)).box;
    assert.ok(g.x < x && g.y < y && g.x + g.nx * g.cell > x + w && g.y + g.ny * g.cell > y + h, code);
  }
});

test('packing loses nothing beyond the step, and refining keeps flat water flat', () => {
  const nx = 9, ny = 7, step = 3;
  const height = Float32Array.from({ length: nx * ny }, (_, i) => (i % nx < 4 ? 400 : 400 + ((i * 7919) % 2600)));
  const water = Float32Array.from({ length: nx * ny }, (_, i) => (i % nx < 4 ? 1 : 0));
  const back = decodeRelief(encodeRelief({ nx, ny, height, water }, step), { nx, ny, step });
  back.height.forEach((h, i) => assert.ok(Math.abs(h - height[i]) <= step / 2 + 1e-6));
  assert.deepEqual([...back.water], [...water]);
  const fine = refine(back);
  assert.deepEqual([fine.nx, fine.ny], [17, 13]);
  for (let j = 0; j < 13; j++) for (let i = 0; i < 6; i++) assert.equal(fine.height[j * 17 + i], back.height[0]);
});

test('the named mountains around Lake Thun are where the terrain has them', () => {
  const { height, nx, ny } = load('THUN');
  for (const l of labels.filter((l) => l.figure)) {
    const i = Math.round(l.x / unit / grids.THUN.km), j = Math.round(l.y / unit / grids.THUN.km);
    assert.ok(i >= 0 && j >= 0 && i < nx && j < ny, l.name);
    assert.ok(Math.abs(height[j * nx + i] - parseFloat(l.figure)) <= grids.THUN.step, `${l.name}: ${height[j * nx + i]}`);
  }
});

test('every trait stands exactly as high as its score', () => {
  const traits = read('../src/data/traits.json'), { height, nx } = massif(traits), peaks = summits(traits);
  const valley = peaks[0].top - (peaks[0].top - peaks[1].top) / (peaks[0].value - peaks[1].value) * peaks[0].value;
  for (const p of peaks) {
    assert.ok(Math.abs(height[p.y * nx + p.x] - p.top) < 1, p.trait);
    assert.ok(Math.abs((p.top - valley) / (peaks[0].top - valley) - p.value / peaks[0].value) < 1e-6, p.trait);
    // Nothing next to a summit may look down on it.
    for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) assert.ok((height[(p.y + j) * nx + p.x + i] ?? 0) <= p.top + 1, p.trait);
  }
  assert.equal(height.length, GRID.nx * GRID.ny);
});

test('Switzerland finds a place that touches nothing', () => {
  for (const code of ['AUS', 'ITA', 'KGZ', 'GBR']) {
    const { path, box, projection } = outline(Number(world.find((c) => c.cca3 === code).ccn3));
    const [[a0, b0], [a1, b1]] = beside(756, projection.scale()).bounds;
    const room = findRoom(path, box, [a1 - a0, b1 - b0]);
    assert.ok(room, code);
    for (const [x, y] of ringsOf(path).flat()) assert.ok(x < room.x || y < room.y || x > room.x + a1 - a0 || y > room.y + b1 - b0, code);
  }
});

test('numbers that people read are round', () => {
  assert.deepEqual([6.9, 23, 148, 0.9].map((v) => handy(v)), [6, 25, 150, 0.8]);
});
