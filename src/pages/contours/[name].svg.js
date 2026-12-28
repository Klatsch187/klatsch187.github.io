/**
 * Contour maps for the page headers, cut from the homepage terrain at build
 * time. Used as a CSS mask, so their colour follows the theme.
 */
import { contours } from 'd3-contour';
import { buildGround, buildTrail } from '../../lib/terrain.js';
import { heroRun } from '../../lib/workouts.js';

// Which part of the terrain each page shows (fractions of the grid).
const WINDOWS = {
  training: [0.16, 0.5], travel: [0.1, 0.66], projects: [0.3, 0.33], games: [0.02, 0.4], about: [0.34, 0.12], reviews: [0.3, 0.56], paintings: [0.12, 0.28], lost: [0.05, 0.2],
};
export const getStaticPaths = () => Object.keys(WINDOWS).map((name) => ({ params: { name } }));

const NX = 340, NZ = 440, W = 210, H = 84;
let ground;

export function GET({ params }) {
  ground ??= buildGround(buildTrail(heroRun.trace), NX, NZ);
  const [x0, z0] = WINDOWS[params.name].map((f, i) => Math.round(f * (i ? NZ - H : NX - W)));
  const values = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) values.push(ground.height[(z0 + H - 1 - j) * NX + x0 + i]);
  const low = Math.min(...values), high = Math.max(...values);
  const step = Math.max(0.85, (high - low) / 34);
  const levels = Array.from({ length: Math.floor((high - low) / step) }, (_, i) => low + (i + 1) * step);
  const k = 1600 / W;
  const rings = (coordinates) =>
    coordinates.flat().filter((r) => r.length > 10)
      .map((r) => 'M' + r.map(([x, y]) => `${(x * k).toFixed(0)} ${(y * k).toFixed(0)}`).join('L') + 'Z').join('');
  const paths = contours().size([W, H]).thresholds(levels)(values)
    .map((c, i) => `<path d="${rings(c.coordinates)}" stroke-width="${i % 5 === 4 ? 2.6 : 1.1}"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="12 12 ${1600 - 24} ${Math.round(H * k) - 24}" preserveAspectRatio="xMidYMid slice"><g fill="none" stroke="#000" stroke-linejoin="round">${paths}</g></svg>`;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } });
}
