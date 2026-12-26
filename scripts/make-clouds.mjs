/**
 * Paints the drifting clouds behind the homepage mountains:
 *   npm run make:clouds   →  public/images/clouds.webp
 *
 * A seamless strip with transparency. Each cloud is a pile of round puffs on a
 * flat base, eaten away at the edges by noise and shaded from above. The page
 * only slides the finished picture, so the sky costs nothing to animate.
 */
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const W = 2400, H = 460;
let seed = 11;
const random = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

// Value noise that repeats every `period` cells in x, so the strip has no seam.
function hash(ix, iy, period) {
  let h = Math.imul(((ix % period) + period) % period, 374761393) + Math.imul(iy, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y, period) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, period), b = hash(ix + 1, iy, period), c = hash(ix, iy + 1, period), d = hash(ix + 1, iy + 1, period);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) {
  let sum = 0, amp = 0.5, cells = 40;
  for (let o = 0; o < 6; o++) {
    sum += noise((x / W) * cells, (y / W) * cells + o * 17, cells) * amp;
    cells *= 2;
    amp *= 0.6;
  }
  return sum;
}
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const clouds = Array.from({ length: 9 }, (_, i) => {
  const width = 150 + random() * 260, height = width * (0.3 + random() * 0.14);
  const x = (i + 0.2 + random() * 0.6) * (W / 9), base = 150 + random() * 260;
  // Side by side along the base, so no puff ever floats on its own.
  const puffs = Array.from({ length: 15 }, (_, k) => {
    const t = (k / 14) * 2 - 1 + (random() - 0.5) * 0.12;
    const r = height * (0.3 + random() * 0.36) * (1 - Math.abs(t) ** 1.6 * 0.62);
    return { x: x + t * width * 0.5, y: base - r * 0.5 - random() * height * 0.55 * (1 - t * t), r };
  });
  // One long, low puff closes the underside.
  puffs.push({ x, y: base - height * 0.16, r: width * 0.44, flat: width * 0.44 / (height * 0.34) });
  return { x, base, width, height, puffs };
});

const pixels = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    let alpha = 0, light = 1;
    for (const c of clouds) {
      let dx = x - c.x;
      if (dx > W / 2) dx -= W; else if (dx < -W / 2) dx += W;
      if (Math.abs(dx) > c.width || y > c.base + 14 || y < c.base - c.height * 2) continue;
      let body = 0;
      for (const p of c.puffs) {
        const px = dx + c.x - p.x, py = y - p.y;
        const d = 1 - (px * px + py * py * 1.15 * (p.flat ?? 1) ** 2) / (p.r * p.r);
        if (d > 0) body = 1 - (1 - body) * (1 - Math.min(1, d * 0.9));
      }
      if (body <= 0) continue;
      const n = fbm(x, y);
      const a = smooth(0.3, 0.78, body + (n - 0.62) * 1.35) * (1 - smooth(c.base - 12, c.base + 8, y + (n - 0.5) * 16));
      if (a > alpha) {
        alpha = a;
        light = smooth(c.base + 6, c.base - c.height * 0.95, y + (n - 0.5) * 46);
      }
    }
    const o = (y * W + x) * 4;
    pixels[o] = 201 + 54 * light;
    pixels[o + 1] = 215 + 40 * light;
    pixels[o + 2] = 230 + 25 * light;
    pixels[o + 3] = Math.round(alpha * 235);
  }
}
await sharp(pixels, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 78, alphaQuality: 80 }).toFile(fileURLToPath(new URL('../public/images/clouds.webp', import.meta.url)));
console.log('public/images/clouds.webp');
