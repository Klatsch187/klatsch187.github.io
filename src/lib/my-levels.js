/** My times and levels as of the last build: from the newest workouts and src/data/gym.json. */
import config from '../data/ironman-config.json';
import field from '../data/field.json';
import strength from '../data/strength.json';
import book from '../data/gym.json';
import { ahead, crowds, gym, today } from './character.js';
import { LEGS } from './race.js';
import { latest } from './workouts.js';

export const newest = Object.fromEntries(LEGS.map((leg) => [leg, latest(leg)]));
/** Seconds per leg and to the finish, null without a workout. */
export const me = today(newest, config);
export const crowd = crowds(strength);
export const lifts = gym(book, crowd);

const place = (leg) => (me[leg] ? Math.round(ahead(me[leg], field.times[leg])) : null);
export const levels = { swim: place('swim'), bike: place('bike'), run: place('run'), strength: lifts.level };
export const overall = place('finish');
