/** The Lake Thun model: 44 x 34 km of real terrain, 560 drawing units wide. */
import { reliefFor } from './relief-data.js';

export const grid = reliefFor('THUN');
/** Drawing units per kilometre. */
export const unit = 560 / ((grid.nx - 1) * grid.km);
const at = (east, north) => ({ x: +(((east - grid.east) / 1000) * unit).toFixed(1), y: +(((grid.north - north) / 1000) * unit).toFixed(1) });

export const scene = {
  box: [0, 0, 560, +((grid.ny - 1) * grid.km * unit).toFixed(1)],
  alpine: true,
  hazy: 0.55,
  light: [0.75, 0.5, -0.45], // from the north-east, where the sun is on a July morning
  view: { turn: -143, tilt: 62, flat: 0.76, margin: [0.12, 0.01, 0.01, 0.01] },
};

/** Swiss coordinates (LV95) and official heights. */
export const labels = [
  { name: 'Thun', kind: 'town', ...at(2614626, 1178755), above: 41, weight: 3, stem: 12 },
  { name: 'Eiger', figure: '3967 m', ...at(2643450, 1158640), weight: 2, lean: -1 },
  { name: 'Mönch', figure: '4110 m', ...at(2642830, 1156510), weight: 1 },
  { name: 'Jungfrau', figure: '4158 m', ...at(2640200, 1154080), weight: 2, lean: 1 },
  { name: 'Niesen', figure: '2362 m', ...at(2616370, 1166130), weight: 1 },
  { name: 'Stockhorn', figure: '2190 m', ...at(2607500, 1171400), weight: 0 },
  { name: 'Niederhorn', figure: '1963 m', ...at(2625689, 1173302), weight: 0 },
];
