/**
 * Visited countries, joined at build time with public facts from the
 * `world-countries` package (that package never reaches the browser).
 */
import world from 'world-countries';
import data from '../data/countries-visited.json';
import { withBase } from './paths.js';

const RADIUS = 6371;
const rad = (deg) => (deg * Math.PI) / 180;

/** Great-circle distance in km. */
export function distanceKm(a, b) {
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * RADIUS * Math.asin(Math.sqrt(h));
}

/** 5241 → "5 241": thin spaces, as Swiss signs write it. */
export const spaced = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u202f');

export const slugify = (name) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const home = data.home;
export const unknownCodes = data.visited.filter((v) => !world.some((c) => c.cca3 === v.code)).map((v) => v.code);

const switzerland = world.find((c) => c.cca3 === 'CHE');

export const countries = data.visited
  .filter((v) => !unknownCodes.includes(v.code))
  .map((v) => {
    const facts = world.find((c) => c.cca3 === v.code);
    const name = v.name || facts.name.common;
    const centre = v.centre ?? v.places?.[0] ?? { lat: facts.latlng[0], lng: facts.latlng[1] };
    const visits = v.visits ?? [];
    const slug = slugify(name);
    return {
      code: v.code,
      num: Number(facts.ccn3),
      name,
      slug,
      href: withBase(`/travel/${slug}/`),
      visits,
      note: v.note ?? '',
      places: v.places ?? [],
      centre: { lat: centre.lat, lng: centre.lng },
      isHome: v.code === 'CHE',
      km: v.code === 'CHE' ? 0 : distanceKm(home, centre),
      partOf: name === facts.name.common ? null : facts.name.common,
      capital: facts.capital?.[0] ?? null,
      languages: Object.values(facts.languages ?? {}),
      area: facts.area,
      timesSwitzerland: facts.area / switzerland.area,
    };
  });

/** One line for a sign or a tooltip: "2016 Munich, 2022 Berlin". */
export const describe = (c) =>
  c.visits.length ? c.visits.map((v) => `${v.year}${v.what ? ` ${v.what}` : ''}`).join(', ') : c.note;

/** Where the globe flies for a visit: its own spot, a place it names, or the country. */
const spot = (c, v) => v.at ?? c.places.find((p) => v.what?.includes(p.name)) ?? c.centre;

/** Every dated trip, oldest first. */
export const trips = countries
  .flatMap((c) => c.visits.map((v) => ({ ...v, at: spot(c, v), country: c })))
  .sort((a, b) => a.year - b.year);
