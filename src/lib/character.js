/**
 * The character sheet: how the levels are worked out, and where the athlete
 * stands. A level is a place in the crowd: 40 means faster (or stronger) than
 * 40 out of 100. The crowds are in src/data/field.json and strength.json.
 */
import { grid, unit } from './lake-thun.js';
import { LEGS, race, startingSpeeds } from './race.js';

// ---- a place in the crowd ---------------------------------------------------------------

/** How many out of 100 are slower. `times`: 101 times in seconds, from the fastest (0 %) to the slowest (100 %). */
export function ahead(seconds, times) {
  if (seconds <= times[0]) return 100;
  if (seconds >= times.at(-1)) return 0;
  const i = times.findIndex((t) => t > seconds);
  return 100 - (i - 1 + (seconds - times[i - 1]) / (times[i] - times[i - 1]));
}

/** Leg times and finish at the pace of the newest workouts, the same sum as in the race calculator. */
export function today(newest, config) {
  const speeds = startingSpeeds(newest, config.model.paceFactors);
  const legs = Object.fromEntries(LEGS.map((leg) => [leg, speeds[leg] ? (config.raceDistanceKm[leg] / speeds[leg]) * 3600 : null]));
  return { ...legs, finish: race(speeds, config.raceDistanceKm, config.model.transitionMinutes)?.total ?? null };
}

/**
 * The outline of a mountain: how many finish at which time, smoothed.
 * Points from 0 to 1, slow on the left, fast on the right, 1 = the summit.
 */
export function ridge(times, [slow, fast], points = 140) {
  const mean = times.reduce((a, b) => a + b, 0) / times.length;
  const spread = Math.sqrt(times.reduce((a, t) => a + (t - mean) ** 2, 0) / times.length);
  const width = spread * 0.3;
  const line = Array.from({ length: points + 1 }, (_, i) => {
    const t = slow + ((fast - slow) * i) / points;
    return [i / points, times.reduce((sum, x) => sum + Math.exp(-0.5 * ((t - x) / width) ** 2), 0)];
  });
  const top = Math.max(...line.map(([, y]) => y));
  return line.map(([x, y]) => [x, y / top]);
}

/** Full steps on the axis between two times. */
export function hours([slow, fast], step) {
  const out = [];
  for (let t = Math.floor(slow / step) * step; t >= fast; t -= step) out.push(t);
  return out;
}

// ---- the gym ------------------------------------------------------------------------------

/** What can be compared. An exercise only shows up once src/data/gym.json has a line for it. */
export const LIFTS = { squat: 'Squat', bench: 'Bench press', deadlift: 'Deadlift', press: 'Shoulder press', pullups: 'Pull-ups' };
/** Nobody keeps count of these, so they are only ticked off, in src/data/side-quests.json. */
export const TRICKS = ['Muscle-up', 'Front lever', 'Planche', 'Handstand'];

/** The weight one single repetition would allow (Epley). Two dumbbells count as one barbell. */
export const single = ({ kg, reps, dumbbells }) => kg * (dumbbells ? 2 : 1) * (reps > 1 ? 1 + reps / 30 : 1);

/** How many out of 100 of one group stay under a value, from the marks that 25, 50, 75 and 90 of them stay under. */
function under(value, marks) {
  const Z = [-0.6745, 0, 0.6745, 1.2816];
  // Between the marks and beyond them along the bell curve that fits.
  const k = value < marks[1] ? 0 : value < marks[2] ? 1 : 2;
  const z = Z[k] + ((value - marks[k]) / (marks[k + 1] - marks[k])) * (Z[k + 1] - Z[k]);
  const t = 1 / (1 + 0.2316419 * Math.abs(z)), tail = 0.3989423 * Math.exp((-z * z) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return 100 * (z > 0 ? 1 - tail : tail);
}

/** The same for a crowd: a list of groups, each [how many people, ...marks]. */
export const stronger = (value, crowd) => crowd.reduce((sum, [n, ...marks]) => sum + n * under(value, marks), 0) / people(crowd);
export const people = (crowd) => crowd.reduce((sum, [n]) => sum + n, 0);

/** The value that `share` out of 100 stay under, found by halving. */
export function markAt(share, crowd) {
  let low = 0, high = 1000;
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (stronger(middle, crowd) < share) low = middle; else high = middle;
  }
  return low;
}

/**
 * The crowds per exercise. Pull-ups come as body weight plus extra weight; only the
 * extra weight is compared, so my own weight is not needed.
 */
export const crowds = ({ lifts, pullups }) => ({
  ...lifts,
  pullups: pullups.map(([n, ...marks]) => {
    const body = marks[1] / marks.pop();
    return [n, ...marks.map((kg) => kg - body)];
  }),
});

/** Every exercise with a number: my newest set, the weight for once, the marks of the crowd and the level. */
export function gym(book, crowd) {
  const list = Object.entries(LIFTS).filter(([id]) => book[id]?.length).map(([id, name]) => {
    const set = book[id].at(-1), max = single(set);
    return { id, name, set, max: Math.round(max), marks: [25, 50, 75, 90].map((share) => markAt(share, crowd[id])), level: Math.round(stronger(max, crowd[id])) };
  });
  return {
    list,
    level: list.length ? Math.round(list.reduce((sum, l) => sum + l.level, 0) / list.length) : null,
    date: list.map((l) => l.set.date).sort().at(-1) ?? null,
  };
}

/** Plates that add up to a weight, heaviest first. */
export function plates(kg) {
  const out = [];
  for (const p of [25, 20, 15, 10, 5, 2.5, 1.25]) while (kg >= p - 0.01) { out.push(p); kg -= p; }
  return out;
}

// ---- the block: Thun and the end of the lake, 7 by 6.6 km -------------------------------
const at = (east, north) => [+(((east - grid.east) / 1000) * unit).toFixed(1), +(((grid.north - north) / 1000) * unit).toFixed(1)];
const [west, top] = at(2609800, 1182200), [east, bottom] = at(2616800, 1175600);
const spot = at(2612900, 1179200);
/** Drawing units per metre of the athlete, who is a giant here. */
const size = 76;
export const scene = {
  grid: { ...grid, cell: grid.km * unit },
  box: [west, top, +(east - west).toFixed(1), +(bottom - top).toFixed(1)],
  light: [0.3, 0.7, -0.82],
  thick: 0.085,
  alpine: true,
  keep: [[-0.3, 1.93], [0.3, 1.93]].map(([x, y]) => ({ x: spot[0] + x * size * 0.8, y: spot[1] - x * size * 0.6, above: y * size })),
  view: { turn: -143, tilt: 76, flat: 0.7, margin: [0.02, 0.1, 0.02, 0.1] },
};
export const stand = { at: spot, size, turn: -129, edge: [(east - west) / 2, (bottom - top) / 2].map((v) => +v.toFixed(2)) };
