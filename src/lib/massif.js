/**
 * A mountain range in which every summit is a score: the traits on the About
 * page. Peaks are set first, then rain carves the valleys between them, and at
 * the end every summit is put back to exactly its height.
 * Runs at build time (src/pages/relief/traits.bin.js).
 */
export const GRID = { nx: 211, ny: 111, step: 5, km: 0.12, times: 1.5, lines: 200 };
const FLOOR = 520, PER_POINT = 370; // metres above sea level, metres per point

function randomiser(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

/** Smooth noise between 0 and 1. */
function makeNoise(seed) {
  const random = randomiser(seed), table = Float32Array.from({ length: 4096 }, random);
  const at = (i, j) => table[((i * 73856093) ^ (j * 19349663)) & 4095];
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y);
    const u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

/** Where each trait stands, in grid cells. Taller ones further back. */
export function summits({ axes, max }) {
  const { nx, ny } = GRID, slot = nx / axes.length;
  const random = randomiser(20260607);
  return axes.map(({ trait, value }, i) => ({
    trait, value,
    x: Math.round(slot * (i + 0.5) + (random() - 0.5) * slot * 0.3),
    y: Math.round(ny * (0.66 - 0.4 * (value / max)) + (i % 2 ? 7 : -5)),
    top: FLOOR + (value * 10 * PER_POINT) / max,
  }));
}

export function massif(traits) {
  const { nx, ny } = GRID, n = nx * ny, random = randomiser(7), noise = makeNoise(11), fine = makeNoise(29);
  const peaks = summits(traits);
  const h = new Float32Array(n);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      // Everything bends a little, so no ridge runs straight.
      const wx = i + (noise(i * 0.07, j * 0.07 + 40) - 0.5) * 13, wy = j + (noise(i * 0.07 + 90, j * 0.07) - 0.5) * 13;
      let best = 0;
      for (const p of peaks) {
        const dx = wx - p.x, dy = wy - p.y, d = Math.hypot(dx, dy * 1.12), way = Math.atan2(dy, dx);
        // Spurs: the flank falls slowly along them and steeply between them.
        const spur = 0.74 + 0.62 * Math.abs(Math.sin(way * 1.5 + p.x)) ** 1.7 + 0.35 * (noise(way * 2.2 + p.x, d * 0.05) - 0.5);
        const reach = 13 + p.value * 1.35, t = d / (reach * spur);
        const flank = (p.top - FLOOR) * (Math.exp(-t * 1.25) * 1.05 - 0.05);
        best = Math.max(best, flank) + Math.min(best, Math.max(0, flank)) * 0.1;
      }
      const rough = (1 - Math.abs(2 * noise(i * 0.13, j * 0.13) - 1)) * 0.75 + (1 - Math.abs(2 * fine(i * 0.27, j * 0.27) - 1)) * 0.25;
      // The valley in front stays low.
      const front = Math.min(1, Math.max(0, (ny * 0.93 - j) / (ny * 0.3)));
      h[j * nx + i] = FLOOR + Math.max(0, best) * (0.74 + 0.36 * rough) * (0.3 + 0.7 * front) + 130 * rough * front + 90 * front;
    }
  }

  // Rain: every drop runs downhill, takes soil where it is fast and leaves it where it slows down.
  const slopeAt = (x, y) => {
    const i = x | 0, j = y | 0, u = x - i, v = y - j, o = j * nx + i;
    const a = h[o], b = h[o + 1], c = h[o + nx], d = h[o + nx + 1];
    return { gx: (b - a) * (1 - v) + (d - c) * v, gy: (c - a) * (1 - u) + (d - b) * u, z: a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v };
  };
  const M = 90; // metres that count as one unit of slope
  for (let drop = 0; drop < 42000; drop++) {
    let x = 1 + random() * (nx - 3), y = 1 + random() * (ny - 3), dx = 0, dy = 0, speed = 1, water = 1, soil = 0;
    for (let life = 0; life < 34; life++) {
      const { gx, gy, z } = slopeAt(x, y), i = x | 0, j = y | 0, u = x - i, v = y - j, o = j * nx + i;
      dx = dx * 0.12 - (gx / M) * 0.88; dy = dy * 0.12 - (gy / M) * 0.88;
      const len = Math.hypot(dx, dy);
      if (len < 1e-5) break;
      dx /= len; dy /= len;
      const px = x + dx, py = y + dy;
      if (px < 1 || py < 1 || px >= nx - 2 || py >= ny - 2) break;
      const fall = (slopeAt(px, py).z - z) / M;
      const carry = Math.max(-fall, 0.012) * speed * water * 5;
      if (soil > carry || fall > 0) {
        const lay = fall > 0 ? Math.min(fall, soil) : (soil - carry) * 0.3;
        soil -= lay;
        h[o] += lay * M * (1 - u) * (1 - v); h[o + 1] += lay * M * u * (1 - v); h[o + nx] += lay * M * (1 - u) * v; h[o + nx + 1] += lay * M * u * v;
      } else {
        const take = Math.min((carry - soil) * 0.28, -fall);
        soil += take;
        // Spread over the neighbours, or the drops would only dig holes.
        for (let b = -1; b <= 2; b++) for (let a = -1; a <= 2; a++) {
          const w = Math.max(0, 1.9 - Math.hypot(a - u, b - v)) / 11.4;
          if (i + a >= 0 && i + a < nx && j + b >= 0 && j + b < ny) h[(j + b) * nx + i + a] -= take * M * w;
        }
      }
      speed = Math.sqrt(Math.max(0, speed * speed - fall * 3.5));
      water *= 0.985;
      x = px; y = py;
    }
  }

  // Wear off the pimples the drops leave behind, most of all on gentle ground.
  for (let round = 0; round < 2; round++) {
    const was = h.slice();
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = j * nx + i, mean = (4 * was[o] + 2 * (was[o - 1] + was[o + 1] + was[o - nx] + was[o + nx]) + was[o - nx - 1] + was[o - nx + 1] + was[o + nx - 1] + was[o + nx + 1]) / 16;
      const steep = Math.hypot(was[o + 1] - was[o - 1], was[o + nx] - was[o - nx]) / 2;
      h[o] += (mean - was[o]) * (steep > 90 ? 0.25 : 0.9);
    }
  }

  // Summits back to their scores; nothing near them may be higher.
  for (const p of peaks) {
    const miss = p.top - h[p.y * nx + p.x];
    for (let j = Math.max(0, p.y - 22); j < Math.min(ny, p.y + 23); j++) {
      for (let i = Math.max(0, p.x - 22); i < Math.min(nx, p.x + 23); i++) {
        const d = Math.hypot(i - p.x, j - p.y), o = j * nx + i;
        h[o] += miss * (0.45 * Math.exp(-d / 2.2) + 0.55 * Math.exp(-(d * d) / 60));
        const lid = p.top - d * 48 - 8;
        if (d > 0 && d < 8 && h[o] > lid) h[o] = lid;
      }
    }
  }

  // A lake where the valley is lowest.
  const water = new Float32Array(n);
  const level = FLOOR + 34, cx = nx * 0.36, cy = ny * 0.86;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const o = j * nx + i, d = Math.hypot((i - cx) / 44, (j - cy) / 9.5) + (noise(i * 0.09, j * 0.09) - 0.5) * 0.5;
      const cover = Math.min(1, Math.max(0, 0.5 + (0.92 - d) * 4));
      water[o] = cover;
      const shore = Math.min(1, Math.max(0, (d - 0.9) * 1.1));
      if (cover > 0.5) h[o] = level;
      else h[o] = Math.max(level + 6, level + 14 * (1 - shore) + (h[o] - level) * shore * shore * (3 - 2 * shore));
    }
  }
  return { nx, ny, height: h, water };
}
