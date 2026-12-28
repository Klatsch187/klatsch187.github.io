/** The mountain range of the About page, built from src/data/traits.json. */
import { deflateSync } from 'node:zlib';
import traits from '../../data/traits.json';
import { GRID, massif } from '../../lib/massif.js';
import { encodeRelief } from '../../lib/relief-data.js';

export const GET = () =>
  new Response(deflateSync(encodeRelief(massif(traits), GRID.step), { level: 9 }), { headers: { 'Content-Type': 'application/octet-stream' } });
