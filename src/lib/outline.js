/**
 * The drawing of a country: its own projection, so that every shape is true to
 * area and fills a square of 560 units. The country pages draw it and
 * scripts/make-relief.mjs lays the terrain grid on exactly the same square.
 */
import { geoArea, geoAzimuthalEqualArea, geoCentroid, geoDistance, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import atlas from 'world-atlas/countries-50m.json' with { type: 'json' };

export const SIZE = 560;
export const shapes = feature(atlas, atlas.objects.countries).features;
export { atlas };

/** The main land of a country; `cropped` if something was left out. */
export function mainland(num) {
  const f = shapes.find((x) => Number(x.id) === num);
  const polygons = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates];
  const parts = polygons.map((coordinates) => ({ type: 'Polygon', coordinates })).map((p) => ({ p, area: geoArea(p), at: geoCentroid(p) }));
  const main = parts.reduce((a, b) => (b.area > a.area ? b : a));
  // Leaves out far-away parts (overseas regions, Alaska) that would shrink the drawing.
  const near = parts.filter((x) => geoDistance(x.at, main.at) < Math.max(0.16, Math.sqrt(main.area) * 0.85));
  const whole = parts.reduce((sum, x) => sum + x.area, 0), drawn = near.reduce((sum, x) => sum + x.area, 0);
  return { type: 'MultiPolygon', coordinates: near.map((x) => x.p.coordinates), cropped: drawn / whole < 0.985 };
}

/** Shape, projection, SVG path and its box [x, y, width, height]. */
export function outline(num) {
  const shape = mainland(num);
  const [lng, lat] = geoCentroid(shape);
  const projection = geoAzimuthalEqualArea().rotate([-lng, -lat]).fitExtent([[16, 16], [SIZE - 16, SIZE - 16]], shape);
  const [[x0, y0], [x1, y1]] = geoPath(projection).bounds(shape);
  return { shape, projection, centre: { lng, lat }, path: geoPath(projection).digits(1)(shape), box: [x0, y0, x1 - x0, y1 - y0] };
}

/** The same country again at another scale, its middle at 0, 0. */
export function beside(num, scale) {
  const shape = mainland(num), [lng, lat] = geoCentroid(shape);
  const projection = geoAzimuthalEqualArea().rotate([-lng, -lat]).scale(scale).translate([0, 0]);
  const draw = geoPath(projection).digits(1);
  return { bounds: draw.bounds(shape), at: (x, y) => { projection.translate([x, y]); return draw(shape); } };
}
