/**
 * The finish time Derny expects for an Ironman, worked out the way the app does it. The app only shows this number
 * and never saves it, so it has to be calculated again here. Copied from github.com/Klatsch187/Derny:
 * src/lib/fitness/race.ts, curve.ts and rider.ts. If the maths changes there, change it here.
 */
const IRONMAN = { swim: 3800, km: 180, climb: 1400, run: 42.195, change: 840, hold: 0.91, lost: 0.03 };
const FADE = { best: 0.095, usual: 0.13, worst: 0.175 };
const DRAG = { road: 0.34, bars: 0.28, tt: 0.245 };
const HOLD = 2400;

/** Speed in m/s at a power on a slope. */
function speedAt(watts, slope, kg, drag) {
  const angle = Math.atan(slope);
  const pull = (kg + 10) * 9.81 * (0.005 * Math.cos(angle) + Math.sin(angle));
  const air = 0.5 * 1.2 * drag;
  let lo = 0.5, hi = 30;
  for (let i = 0; i < 40; i++) {
    const v = (lo + hi) / 2;
    if (air * v ** 3 + pull * v > watts * 0.975) hi = v;
    else lo = v;
  }
  return (lo + hi) / 2;
}

function rideTime(race, watts, { kg, position }) {
  const drag = DRAG[position] * (kg / 75) ** 0.45;
  const metres = race.km * 1000;
  const slope = Math.max((2 * race.climb) / metres / 0.95, Math.min(0.07, 0.015 + (0.0025 * race.climb) / race.km));
  const up = race.climb / slope;
  const easy = Math.max(0.3, 0.98 - 12 * slope);
  const seconds = up / speedAt(watts * 1.05, slope, kg, drag) + (metres - 2 * up) / speedAt(watts * 0.98, 0, kg, drag) + up / Math.min(13.5, speedAt(watts * easy, -slope, kg, drag));
  return seconds * (1 + race.lost);
}

/** How fast power falls over the hours, judged by the longest ride in minutes and the hours a week lately. */
export function fadeFrom(longest, hours) {
  if (!longest) return FADE.usual;
  const part = (x, lo, hi) => Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return FADE.worst + (FADE.best - FADE.worst) * (0.6 * part(longest, 45, 240) + 0.4 * part(hours, 2, 10));
}

/** Seconds from start to finish, or null as long as Derny doesn't know a time over 10 km on foot and 400 m in the water. */
export function ironman({ ftp, kg, fade, position = 'road', run10k, swim400 }, course = {}) {
  if (!ftp || !kg || !run10k || !swim400) return null;
  const race = { ...IRONMAN, km: course.km ?? IRONMAN.km, climb: course.climb ?? IRONMAN.climb };
  let ride = race.km * 130;
  for (let i = 0; i < 25; i++) ride = (ride + rideTime(race, ftp * Math.max(ride, HOLD) ** -fade * HOLD ** fade * race.hold, { kg, position })) / 2;
  const run = run10k * (race.run / 10) ** 1.1 * 1.13;
  const swim = (swim400 / 4) * 1.06 * 15 * (race.swim / 1500) ** 1.03;
  return swim + ride + run + race.change;
}
