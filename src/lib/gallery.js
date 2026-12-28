/**
 * The gallery hut in metres: its walls, windows and doors, and where the
 * paintings hang (src/scripts/gallery.js, hut.js). x to the right, z towards the
 * visitor, who comes in by the front door in the middle. The back wall has a tall
 * window in the middle and a door at the right end. The hut grows with the number
 * of paintings; from three on they use the side walls too.
 */
export const HEIGHT = 3.8, THICK = 0.24, EYE = 2;
const WINDOW = { w: 2.8, sill: 0.55, shoulder: 4 }, DOOR = { w: 1.25, h: 2.45 };
const ENTRANCE = { x: 0, w: 1.4, h: 2.45 }, FRONT = { w: 1.3, sill: 1, top: 2.35, each: 3.4 };
const GAP = 1.6; // room for the visitor, who stands beside a painting
const CORNER = 1.2, BESIDE = 1.15; // from a corner, and next to the window
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Width and height on the wall. Larger than life, or small ones would be stamps. */
export function drawn({ ratio, size }) {
  const long = size ? clamp((Math.max(...size) / 100) * 3.2, 1.3, 2.2) : 1.7;
  return ratio >= 1 ? [long, long / ratio] : [long * ratio, long];
}

/** The outline of a door or window, seen from the front. */
export function outline({ x = 0, w, h, sill = 0.001, top = h, shoulder = top, peak }) {
  const a = x - w / 2, b = x + w / 2;
  return [[a, sill], [b, sill], [b, shoulder], ...(peak ? [[x, peak]] : []), [a, shoulder]];
}

export function hang(paintings) {
  const all = paintings.map((p, i) => { const [w, h] = drawn(p); return { i, w, h }; });
  const side = all.length < 3 ? 0 : all.length < 5 ? 1 : all.length < 9 ? 2 : 3;
  const left = all.slice(0, side), back = all.slice(side, all.length - side), right = side ? all.slice(-side) : [];
  const half = Math.ceil(back.length / 2), before = back.slice(0, half), after = back.slice(half);

  const row = (list) => list.reduce((sum, p) => sum + p.w, 0) + GAP * Math.max(0, list.length - 1);
  const width = 2 * Math.max(5, WINDOW.w / 2 + BESIDE + row(before) + CORNER, WINDOW.w / 2 + BESIDE + row(after) + (after.length ? GAP * 0.75 : 0) + DOOR.w + 0.6);
  const depth = Math.max(6.8, row(left) + 2 * CORNER + 0.4, row(right) + 2 * CORNER + 0.4);
  // The roof: its ridge runs from the back to the front.
  const rise = clamp(width * 0.25, 2.5, 3.8);
  const door = { ...DOOR, x: width / 2 - 0.6 - DOOR.w / 2 };
  const window = { ...WINDOW, x: 0, peak: WINDOW.shoulder + (rise / (width / 2)) * (WINDOW.w / 2) };
  // The front: as many windows as there is room for beside the door, and one under the ridge.
  const free = width / 2 - 1.5, count = Math.max(1, Math.floor(free / FRONT.each));
  const windows = [-1, 1].flatMap((s) => Array.from({ length: count }, (_, k) => ({ ...FRONT, x: s * (1.3 + (free * (k + 0.5)) / count) })));
  const attic = { x: 0, w: 0.8, sill: HEIGHT + 0.4, top: HEIGHT + 1.2 };

  // n: out of the wall. r: to the right for somebody looking at it.
  const facing = {
    left: { n: [1, 0], r: [0, -1], from: [-width / 2, depth / 2], turn: Math.PI / 2 },
    back: { n: [0, 1], r: [1, 0], from: [-width / 2, -depth / 2], turn: 0 },
    right: { n: [-1, 0], r: [0, 1], from: [width / 2, -depth / 2], turn: -Math.PI / 2 },
  };
  const places = [];
  /** Spreads a row evenly between two points of a wall. */
  const put = (wall, list, start, end) => {
    const { n, r, from, turn } = facing[wall];
    const spare = (end - start - row(list)) / (list.length + 1);
    let at = start + spare;
    for (const p of list) {
      const u = at + p.w / 2, x = from[0] + r[0] * u, z = from[1] + r[1] * u, aside = p.w / 2 + 0.5;
      places[p.i] = {
        wall, u, x, y: EYE, z, w: p.w, h: p.h, n, r, turn,
        stand: [x + n[0] * 0.95 - r[0] * aside, z + n[1] * 0.95 - r[1] * aside],
      };
      at += p.w + GAP + spare;
    }
  };
  put('left', left, CORNER, depth - CORNER);
  put('back', before, CORNER, width / 2 - WINDOW.w / 2 - BESIDE);
  put('back', after, width / 2 + WINDOW.w / 2 + BESIDE, width / 2 + door.x - DOOR.w / 2 - GAP * 0.75);
  put('right', right, CORNER, depth - CORNER);
  return { width, depth, rise, front: { door: { ...ENTRANCE }, windows, attic }, back: { door, window }, places };
}
