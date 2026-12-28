/**
 * Real terrain for the country pages:
 *   npm run make:relief            every visited country that has none yet
 *   npm run make:relief -- PRT     this one (again)
 * "npm run dev" and "npm run build" do the first one by themselves (--optional:
 * offline they carry on, and the page shows the flat outline for now).
 *
 * Writes public/relief/<code>.bin and its entry in src/data/relief.json.
 * Heights come from the public Terrain Tiles on AWS, lakes from Natural Earth;
 * both are fetched once and only while this script runs. Without terrain a
 * country page simply shows the flat outline.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import sharp from 'sharp';
import { SIZE, outline } from '../src/lib/outline.js';
import { encodeRelief, handy } from '../src/lib/relief-data.js';

const TILES = process.env.RELIEF_TILES ?? 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const LAKES = ['ne_10m_lakes', 'ne_10m_lakes_europe'].map((n) => `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/${n}.geojson`);
const POINTS = 22000; // per country, enough for a cell of about 3 drawing units

const at = (path) => new URL(path, import.meta.url);
const read = (path) => JSON.parse(readFileSync(at(path), 'utf8'));
const rad = Math.PI / 180;

async function get(url) {
  for (let tries = 1; ; tries++) {
    const answer = await fetch(url).catch((error) => ({ ok: false, status: error.message }));
    if (answer.ok) return answer;
    if (tries === 3) throw new Error(`${url} answered ${answer.status}`);
    await new Promise((r) => setTimeout(r, 800 * tries));
  }
}

/** A function (lng, lat) → metres for one zoom level; fetches tiles as needed. */
function terrain(zoom) {
  const n = 2 ** zoom, tiles = new Map();
  const load = (x, y) => {
    const key = `${x}/${y}`;
    if (!tiles.has(key)) {
      tiles.set(key, get(TILES.replace('{z}', zoom).replace('{x}', x).replace('{y}', y))
        .then((r) => r.arrayBuffer())
        .then((b) => sharp(Buffer.from(b)).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
    }
    return tiles.get(key);
  };
  return async (lng, lat) => {
    const x = (((lng / 360 + 0.5) % 1) + 1) % 1 * n, s = Math.sin(lat * rad), y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
    if (y < 0 || y >= n) return 0;
    const { data, info } = await load(Math.floor(x), Math.floor(y));
    const o = (Math.floor((y % 1) * info.height) * info.width + Math.floor((x % 1) * info.width)) * info.channels;
    return data[o] * 256 + data[o + 1] + data[o + 2] / 256 - 32768;
  };
}

/** Sea floor (below zero and connected to the edge) becomes 0. */
function drain(h, nx, ny) {
  const seen = new Uint8Array(nx * ny), queue = [];
  const visit = (i, j) => { const o = j * nx + i; if (i >= 0 && j >= 0 && i < nx && j < ny && !seen[o] && h[o] <= 0) { seen[o] = 1; queue.push(o); } };
  for (let i = 0; i < nx; i++) { visit(i, 0); visit(i, ny - 1); }
  for (let j = 0; j < ny; j++) { visit(0, j); visit(nx - 1, j); }
  for (const o of queue) { const i = o % nx, j = (o - i) / nx; visit(i - 1, j); visit(i + 1, j); visit(i, j - 1); visit(i, j + 1); h[o] = 0; }
}

/** Share of every cell that is lake, from 4 x 4 samples, and one level per lake. */
function flood(lakes, projection, grid, h) {
  const { x, y, cell, nx, ny } = grid, water = new Float32Array(nx * ny);
  for (const polygon of lakes) {
    if (polygon[0].every((p) => { const q = projection(p); return !q || q[0] < x || q[1] < y || q[0] > x + nx * cell || q[1] > y + ny * cell; })) continue;
    const rings = polygon.map((ring) => ring.map((p) => { const [a, b] = projection(p); return [(a - x) / cell, (b - y) / cell]; }));
    const xs = rings[0].map((p) => p[0]), ys = rings[0].map((p) => p[1]);
    const inside = (px, py) => rings.reduce((odd, ring) => {
      for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
        const [ax, ay] = ring[i], [bx, by] = ring[k];
        if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) odd = !odd;
      }
      return odd;
    }, false);
    const cells = [];
    for (let j = Math.max(0, Math.floor(Math.min(...ys))); j <= Math.min(ny - 1, Math.max(...ys)); j++) {
      for (let i = Math.max(0, Math.floor(Math.min(...xs))); i <= Math.min(nx - 1, Math.max(...xs)); i++) {
        let hits = 0;
        for (let k = 0; k < 16; k++) if (inside(i + ((k % 4) + 0.5) / 4, j + (Math.floor(k / 4) + 0.5) / 4)) hits++;
        if (!hits) continue;
        water[j * nx + i] = Math.min(1, water[j * nx + i] + hits / 16);
        if (hits >= 8) cells.push(j * nx + i);
      }
    }
    const level = cells.map((o) => h[o]).sort((a, b) => a - b)[cells.length >> 1];
    for (const o of cells) h[o] = level;
  }
  return water;
}

export async function makeRelief(num, lakes) {
  const { projection, centre, box: [x0, y0, w, h] } = outline(num);
  const cell = Math.max(Math.sqrt((w * h) / POINTS), w / 250, h / 250);
  const grid = { x: x0 - cell, y: y0 - cell, cell, nx: Math.ceil(w / cell) + 3, ny: Math.ceil(h / cell) + 3 };
  const km = (cell / projection.scale()) * 6371;
  // Tiles about twice as fine as the grid; the average of 3 x 3 samples goes into each cell.
  const zoom = Math.min(11, Math.max(2, Math.ceil(Math.log2((156.543 * Math.cos(centre.lat * rad) * 2) / km))));
  const metres = terrain(zoom), height = new Float32Array(grid.nx * grid.ny);
  for (let j = 0; j < grid.ny; j++) {
    await Promise.all(Array.from({ length: grid.nx }, async (_, i) => {
      let sum = 0;
      for (let k = 0; k < 9; k++) {
        const [lng, lat] = projection.invert([grid.x + (i + ((k % 3) + 0.5) / 3) * cell, grid.y + (j + (Math.floor(k / 3) + 0.5) / 3) * cell]);
        sum += await metres(lng, lat);
      }
      height[j * grid.nx + i] = sum / 9;
    }));
  }
  drain(height, grid.nx, grid.ny);
  const water = flood(lakes, projection, grid, height);
  for (let o = 0; o < height.length; o++) height[o] = Math.max(-450, height[o]);

  const top = height.reduce((a, b) => Math.max(a, b)), low = height.reduce((a, b) => Math.min(a, b));
  const step = Math.max(1, Math.round((top - low) / 900));
  const units = cell / km / 1000; // drawing units per metre
  const entry = {
    nx: grid.nx, ny: grid.ny, step, x: +grid.x.toFixed(3), y: +grid.y.toFixed(3), cell: +cell.toFixed(5), km: +km.toFixed(2),
    // Flat countries are stretched more, but still end up flatter than mountainous ones.
    times: handy((0.105 * Math.max(w, h) * (top / (top + 1100))) / (top * units)),
    lines: handy(top / 14, [1, 2, 2.5, 5, 10]),
  };
  return { entry, height, water, bytes: deflateSync(encodeRelief({ ...grid, height, water }, step), { level: 9 }) };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1].replaceAll('\\', '/').replace(/^([A-Za-z]:)/, '/$1')}`).href) {
  const { visited } = read('../src/data/countries-visited.json');
  const world = read('../node_modules/world-countries/dist/countries.json');
  const relief = read('../src/data/relief.json');
  const optional = process.argv.includes('--optional');
  const wanted = process.argv.slice(2).filter((c) => !c.startsWith('--')).map((c) => c.toUpperCase());
  const codes = wanted.length ? wanted : visited.map((v) => v.code).filter((c) => !relief.grids[c]);
  if (!codes.length) { if (!optional) console.log('Every visited country has its terrain already.'); }
  else await make(codes, relief).catch((error) => {
    if (!optional) throw error;
    console.warn(`No terrain for ${codes.join(', ')} yet, the flat outline stands in. (${error.message})`);
  });

  async function make(codes, relief) {
    const lakes = (await Promise.all(LAKES.map((url) => get(url).then((r) => r.json()))))
      .flatMap((f) => f.features).flatMap(({ geometry: g }) => (g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]));
    for (const code of codes) {
      const facts = world.find((c) => c.cca3 === code);
      if (!facts) { console.error(`${code} is no ISO 3166-1 alpha-3 code.`); process.exitCode = 1; continue; }
      const { entry, bytes } = await makeRelief(Number(facts.ccn3), lakes);
      writeFileSync(at(`../public/relief/${code.toLowerCase()}.bin`), bytes);
      relief.grids[code] = entry;
      console.log(`${facts.name.common}: ${entry.nx} x ${entry.ny} points, ${entry.km} km apart, ${Math.round(bytes.length / 1024)} KB, drawn ${entry.times} times taller.`);
    }
    const rows = Object.entries(relief.grids).map(([code, g]) => `    ${JSON.stringify(code)}: ${JSON.stringify(g).replaceAll(',"', ', "').replaceAll('":', '": ').replace(/^\{/, '{ ').replace(/\}$/, ' }')}`);
    writeFileSync(at('../src/data/relief.json'), `{\n  "_README": ${JSON.stringify(relief._README)},\n  "grids": {\n${rows.join(',\n')}\n  }\n}\n`);
  }
}
