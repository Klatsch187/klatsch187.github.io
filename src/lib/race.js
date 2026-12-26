/**
 * The maths behind the race calculator. Speeds are RACE speeds in km/h; the
 * projection itself is the one in ironman.js, with no extra fade on top.
 */
import { projectFinish } from './ironman.js';

export const LEGS = ['swim', 'bike', 'run'];
const FLAT = { swim: 1, bike: 1, run: 1 };

/** Finish time and leg times in seconds, or null if a speed is missing. */
export function race(speeds, distances, transitionMinutes) {
  return projectFinish(speeds, { raceDistanceKm: distances, model: { paceFactors: FLAT, transitionMinutes } });
}

/**
 * Speed one leg needs to hit the goal while everything else stays the same.
 * null = not possible on that leg alone, however fast.
 */
export function speedNeeded(leg, speeds, distances, transitionMinutes, goalSeconds) {
  const now = race(speeds, distances, transitionMinutes);
  if (!now) return null;
  const left = goalSeconds - (now.total - now.legs[leg]);
  return left > 0 ? distances[leg] / (left / 3600) : null;
}

/** Race speeds to start from: the newest workout per sport, slowed by the config's pace factor. */
export function startingSpeeds(workoutsBySport, paceFactors) {
  return Object.fromEntries(
    LEGS.map((leg) => {
      const w = workoutsBySport[leg];
      return [leg, w ? w.km / (w.seconds / 3600) / (paceFactors[leg] ?? 1) : null];
    })
  );
}
