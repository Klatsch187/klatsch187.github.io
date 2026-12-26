/**
 * A globe drawn with d3-geo on a 2D canvas: sharp at any size, light to load.
 * Coarse country shapes while it moves, detailed ones when it rests.
 */
import { geoArea, geoCentroid, geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath, geoContains } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import coarseTopo from 'world-atlas/countries-110m.json';

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function createGlobe(canvas, { home, countries, onPick }) {
  const g = canvas.getContext('2d');
  const byNum = new Map(countries.map((c) => [c.num, c]));
  // Overseas parts more than 5000 km away stay plain: French Guiana is not a trip to France.
  const mainParts = (f) => {
    if (f.geometry.type !== 'MultiPolygon') return f;
    const parts = f.geometry.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates }));
    const main = geoCentroid(parts.reduce((a, b) => (geoArea(b) > geoArea(a) ? b : a)));
    const near = parts.filter((p) => geoDistance(geoCentroid(p), main) < 5000 / 6371);
    return { ...f, geometry: { type: 'MultiPolygon', coordinates: near.map((p) => p.coordinates) } };
  };
  const load = (topo) => ({
    land: feature(topo, topo.objects.land),
    borders: mesh(topo, topo.objects.countries, (a, b) => a !== b),
    visited: feature(topo, topo.objects.countries).features.filter((f) => byNum.has(Number(f.id))).map(mainParts),
  });
  const coarse = load(coarseTopo);
  let fine = coarse;
  const graticule = geoGraticule10();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const projection = geoOrthographic().clipAngle(90).precision(0.4);
  const path = geoPath(projection, g);
  let size = 1, dpr = 1, zoom = 1, rotation = [-home.lng, -28], selected = null, target = null, arc = 0, moving = false;
  let taken = []; // label boxes already on the picture
  let colours = {}, flight = 0, queued = 0;

  function readColours() {
    colours = Object.fromEntries(['sea', 'land', 'line', 'ink', 'sign', 'red', 'paper', 'contour'].map((n) => [n, css(`--${n}`)]));
    colours.dark = document.documentElement.dataset.theme === 'dark';
  }

  function draw() {
    queued = 0;
    const shapes = moving ? coarse : fine;
    const r = (size / 2 - 6) * zoom;
    projection.scale(r).translate([size / 2, size / 2]).rotate(rotation);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    g.save();
    g.beginPath(); g.arc(size / 2, size / 2, size / 2 - 5, 0, 7); g.clip(); // the frame stays round when zoomed

    g.beginPath(); path({ type: 'Sphere' }); g.fillStyle = colours.sea; g.fill();
    g.beginPath(); path(graticule); g.strokeStyle = colours.dark ? 'rgba(255,255,255,.08)' : 'rgba(10,110,180,.16)'; g.lineWidth = 1; g.stroke();
    g.beginPath(); path(shapes.land); g.fillStyle = colours.land; g.fill();
    g.beginPath();
    for (const f of shapes.visited) path(f);
    g.fillStyle = colours.sign; g.fill();
    g.beginPath(); path(shapes.borders); g.strokeStyle = colours.dark ? 'rgba(10,26,38,.75)' : 'rgba(80,100,100,.42)'; g.lineWidth = 0.8; g.stroke();

    if (selected) {
      const f = shapes.visited.find((v) => Number(v.id) === selected.num);
      if (f) { g.beginPath(); path(f); g.fillStyle = colours.red; g.fill(); }
    }
    // Light from the north-west, shade towards the south-east.
    const glow = g.createRadialGradient(size * 0.34, size * 0.28, size * 0.05, size / 2, size / 2, size / 2);
    const [warm, cool] = colours.dark ? ['190,225,240', '2,8,14'] : ['255,248,220', '40,66,110'];
    const [w, c] = colours.dark ? [0.1, 0.62] : [0.24, 0.36];
    for (const [at, rgb, alpha] of [[0, warm, w], [0.25, warm, w * 0.55], [0.5, warm, 0], [0.501, cool, 0], [0.7, cool, c * 0.16], [0.86, cool, c * 0.5], [1, cool, c]]) {
      glow.addColorStop(at, `rgba(${rgb},${alpha})`);
    }
    g.beginPath(); path({ type: 'Sphere' }); g.fillStyle = glow; g.fill();

    const facing = ([lng, lat]) => geoDistance([lng, lat], [-rotation[0], -rotation[1]]) < Math.PI / 2;
    if (selected && !selected.isHome && arc > 0) {
      const to = geoInterpolate([home.lng, home.lat], [target.lng, target.lat]);
      const line = { type: 'LineString', coordinates: Array.from({ length: 65 }, (_, i) => to((i / 64) * arc)) };
      g.lineCap = 'round';
      g.beginPath(); path(line); g.strokeStyle = '#000'; g.lineWidth = 6; g.stroke();
      g.beginPath(); path(line); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
      if (arc < 1) dot(to(arc), 6, colours.sign);
    }
    taken = [];
    const dots = selected ? selected.places : [];
    g.font = '700 15px Hind, sans-serif';
    g.textBaseline = 'middle';
    for (const p of dots) {
      const at = [p.lng, p.lat];
      if (!facing(at)) continue;
      dot(at, 5, '#fff');
      if (!moving) label(p.name, at);
    }
    if (facing([home.lng, home.lat])) {
      dot([home.lng, home.lat], 6, colours.sign);
      if (!moving && zoom < 3 && !selected?.isHome) label(home.name, [home.lng, home.lat], -1);
    }
    g.restore();
    g.beginPath(); g.arc(size / 2, size / 2, size / 2 - 5, 0, 7); g.strokeStyle = colours.ink; g.lineWidth = 2; g.stroke();
  }
  function dot(at, r, fill) {
    const p = projection(at);
    g.beginPath(); g.arc(p[0], p[1], r, 0, 7);
    g.fillStyle = fill; g.fill(); g.strokeStyle = '#000'; g.lineWidth = 2; g.stroke();
  }
  /** A small white plate next to a dot, on the first side where it covers no other label. */
  function label(text, at, side = 1) {
    const [x, y] = projection(at);
    const w = g.measureText(text).width + 14, h = 24;
    const right = x + 11, left = x - 11 - w;
    const spots = side > 0 ? [[right, y - 12], [left, y - 12]] : [[left, y - 12], [right, y - 12]];
    spots.push([right, y - 34], [right, y + 10], [left, y - 34], [left, y + 10]);
    const free = ([l, t]) => !taken.some((b) => l < b[0] + b[2] && l + w > b[0] && t < b[1] + b[3] && t + h > b[1]);
    const [l, t] = spots.find(free) ?? spots[0];
    taken.push([l - 2, t - 2, w + 4, h + 4]);
    g.fillStyle = '#fff'; g.fillRect(l, t, w, h);
    g.strokeStyle = '#000'; g.lineWidth = 1.5; g.strokeRect(l, t, w, h);
    g.fillStyle = '#000'; g.fillText(text, l + 7, t + 14);
  }
  const invalidate = () => { queued ||= requestAnimationFrame(draw); };

  function resize() {
    size = canvas.clientWidth || 1;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = canvas.height = Math.round(size * dpr);
    invalidate();
  }

  const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
  /** Turn to a country and draw the flight from home. Resolves when it has landed. */
  function flyTo(country, { ms = 1700, at = country.centre } = {}) {
    cancelAnimationFrame(flight);
    selected = country;
    target = at;
    const a = [-rotation[0], -rotation[1]];
    const b = [at.lng, at.lat];
    const turn = geoInterpolate(a, b);
    const z0 = zoom, z1 = country.zoom;
    const far = geoDistance(a, b);
    return new Promise((done) => {
      const finish = () => { moving = false; zoom = z1; arc = 1; const c = turn(1); rotation = [-c[0], -c[1]]; invalidate(); done(); };
      if (calm || ms === 0) return finish();
      moving = true;
      let start = 0;
      const step = (now) => {
        start ||= now;
        const t = Math.min(1, (now - start) / ms);
        const c = turn(far > 1e-6 ? ease(t) : 1);
        rotation = [-c[0], -c[1]];
        // Pull back in the middle of a long flight.
        zoom = z0 + (z1 - z0) * ease(t) - Math.sin(Math.PI * t) * Math.min(1, far) * Math.max(0, Math.min(z0, z1) - 1) * 0.6;
        arc = Math.min(1, t * 1.15);
        draw();
        if (t < 1) flight = requestAnimationFrame(step); else finish();
      };
      flight = requestAnimationFrame(step);
    });
  }

  // ---- drag to turn, click to pick ---------------------------------------------
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button) return;
    drag = { x: e.clientX, y: e.clientY, r: [...rotation], moved: false };
  });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (!drag.moved) { drag.moved = true; cancelAnimationFrame(flight); moving = true; canvas.dispatchEvent(new CustomEvent('grab')); }
    const k = 57 / (size / 2) / zoom;
    rotation = [drag.r[0] + dx * k, Math.max(-85, Math.min(85, drag.r[1] - dy * k))];
    invalidate();
  });
  const release = () => { if (drag?.moved) { moving = false; invalidate(); } const d = drag; drag = null; return d; };
  addEventListener('pointercancel', release);
  addEventListener('pointerup', (e) => {
    const d = release();
    if (!d || d.moved) return;
    const box = canvas.getBoundingClientRect();
    const at = projection.invert([e.clientX - box.left, e.clientY - box.top]);
    if (!at || at.some(Number.isNaN)) return;
    const hit = fine.visited.find((f) => geoContains(f, at));
    if (hit) onPick?.(byNum.get(Number(hit.id)));
  });

  readColours();
  resize();
  addEventListener('resize', resize);
  addEventListener('themechange', () => { readColours(); invalidate(); });
  document.fonts?.ready.then(invalidate);
  import('world-atlas/countries-50m.json').then((m) => { fine = load(m.default ?? m); invalidate(); }).catch(() => {});

  return { flyTo, resize, get selected() { return selected; } };
}
