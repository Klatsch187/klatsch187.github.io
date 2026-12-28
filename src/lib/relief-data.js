/**
 * Terrain grids: public/relief/<code>.bin, described in src/data/relief.json.
 *
 * Three planes of nx * ny bytes, zlib-compressed: low byte, high byte, lakes.
 * A height is stored as the difference to what its neighbours suggest
 * (left + above - above left), which keeps a whole country under 22 KB.
 */
import grids from '../data/relief.json' with { type: 'json' };

export const reliefFor = (code) => grids.grids[code] ?? null;

/** bytes → { nx, ny, height: metres, water: 0..1 } */
export function decodeRelief(bytes, { nx, ny, step }) {
  const n = nx * ny;
  if (bytes.length !== n * 3) throw new Error(`Expected ${n * 3} bytes of terrain, got ${bytes.length}.`);
  const units = new Int32Array(n), height = new Float32Array(n), water = new Float32Array(n);
  for (let j = 0, o = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++, o++) {
      const z = bytes[o] | (bytes[o + n] << 8);
      const left = i ? units[o - 1] : 0, above = j ? units[o - nx] : 0, corner = i && j ? units[o - nx - 1] : 0;
      units[o] = left + above - corner + (z & 1 ? -((z + 1) >> 1) : z >> 1);
      height[o] = units[o] * step - 500;
      water[o] = ((bytes[o + 2 * n] + (i ? Math.round(water[o - 1] * 255) : 0)) & 255) / 255;
    }
  }
  return { nx, ny, height, water };
}

/** The reverse, used by scripts/make-relief.mjs. */
export function encodeRelief({ nx, ny, height, water }, step) {
  const n = nx * ny, bytes = new Uint8Array(n * 3);
  const unit = (i, j) => (i < 0 || j < 0 ? 0 : Math.round((height[j * nx + i] + 500) / step));
  const cover = (i, j) => (i < 0 ? 0 : Math.round(Math.round(water[j * nx + i] * 15) * 17));
  for (let j = 0, o = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++, o++) {
      const d = unit(i, j) - unit(i - 1, j) - unit(i, j - 1) + (i && j ? unit(i - 1, j - 1) : 0);
      const z = d >= 0 ? 2 * d : -2 * d - 1;
      bytes[o] = z & 255;
      bytes[o + n] = z >> 8;
      bytes[o + 2 * n] = (cover(i, j) - cover(i - 1, j)) & 255;
    }
  }
  return bytes;
}

/**
 * Twice as many points with soft curves between them. Flat stays flat, so
 * lakes keep a level surface.
 */
export function refine({ nx, ny, height, water }) {
  const mx = nx * 2 - 1, my = ny * 2 - 1;
  const between = (a, b, c, d) => {
    const low = Math.min(b, c), room = Math.abs(c - b) * 0.15;
    return Math.min(low + Math.abs(c - b) + room, Math.max(low - room, (9 * (b + c) - a - d) / 16));
  };
  const spread = (from, soft) => {
    const out = new Float32Array(mx * my);
    for (let j = 0; j < ny; j++) {
      const row = j * nx, to = j * 2 * mx;
      for (let i = 0; i < nx; i++) {
        out[to + i * 2] = from[row + i];
        if (i < nx - 1) {
          const b = from[row + i], c = from[row + i + 1];
          out[to + i * 2 + 1] = soft ? between(from[row + Math.max(0, i - 1)], b, c, from[row + Math.min(nx - 1, i + 2)]) : (b + c) / 2;
        }
      }
    }
    for (let j = 0; j < ny - 1; j++) {
      const at = (k) => Math.min(ny - 1, Math.max(0, k)) * 2 * mx;
      const [a, b, c, d] = [at(j - 1), at(j), at(j + 1), at(j + 2)], to = (j * 2 + 1) * mx;
      for (let i = 0; i < mx; i++) out[to + i] = soft ? between(out[a + i], out[b + i], out[c + i], out[d + i]) : (out[b + i] + out[c + i]) / 2;
    }
    return out;
  };
  return { nx: mx, ny: my, height: spread(height, true), water: spread(water, false) };
}

/** Rounds to a number that reads well: 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15 ... */
export function handy(value, steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
  const power = 10 ** Math.floor(Math.log10(value));
  return steps.reduce((best, s) => (Math.abs(s * power - value) < Math.abs(best - value) ? s * power : best), power);
}
