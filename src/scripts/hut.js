/**
 * The gallery hut from outside: the same one stands on the homepage trail
 * (landscape.js) and on the paintings page (gallery.js). Flat faces with vertex
 * colours, made for propMaterial (props.js), in metres. x to the right, z towards
 * the visitor, y = 0 is the floor inside. Its measurements come from hang().
 */
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import { HEIGHT, THICK, outline } from '../lib/gallery.js';

const BOARDS = ['#a47547', '#98693f', '#ad7f50', '#8f6039'], SEAM = '#6b472a', POST = '#7c5432', TRIM = '#c49a66';
const STONES = ['#c9c3b6', '#b8b0a2', '#d5d0c5', '#aca495'], JOINT = '#8d8578';
const SLATES = ['#6d7578', '#626a6e', '#788083', '#586064'], SLATE = '#4c5357';
const FRAME = '#f3eee2', RED = '#d8232a', DARK = '#a5181e', YELLOW = '#ffc800', GLASS = '#33454f';
export const FOOT = 0.34; // from the floor inside down to the meadow

/** The last metres of the trail before the front door: x, and how far from the wall. The runner waits at WAIT. */
export const APPROACH = [[2, 6.4], [0.35, 2.9], [0, 1.15]], WAIT = 4.2;
/** The easel by the front door: x, how far from the wall, and how it is turned. */
export const EASEL = { x: -3.5, z: 2.8, turn: 0.5 };

/** The same "random" numbers on every visit. */
export const chance = (i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** Collects flat faces in one geometry. `how`: 1 shaded, 0.5 plain colour, 0 glows at night. */
class Faces {
  at = []; paint = []; tint = new Color();

  face(points, colour, how = 1) {
    const { r, g, b } = this.tint.set(colour);
    for (let i = 2; i < points.length; i++) {
      for (const p of [points[0], points[i - 1], points[i]]) { this.at.push(...p); this.paint.push(r, g, b, how); }
    }
  }

  /** A box from its corners: x0, x1, y0, y1, z0, z1. */
  box([x0, x1, y0, y1, z0, z1], colour, how) {
    const c = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
    for (const f of [[4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2], [6, 7, 3, 2], [0, 1, 5, 4]]) this.face(f.map(c), colour, how);
  }

  /** A square timber between two points. */
  beam(from, to, r, colour) {
    const d = to.map((v, i) => v - from[i]), long = Math.hypot(...d), side = Math.hypot(d[0], d[2]) || 1;
    const u = Math.hypot(d[0], d[2]) < 0.001 ? [r, 0, 0] : [(d[2] / side) * r, 0, (-d[0] / side) * r];
    const v = [(d[1] * u[2] - d[2] * u[1]) / long, (d[2] * u[0] - d[0] * u[2]) / long, (d[0] * u[1] - d[1] * u[0]) / long];
    const ring = (p) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => p.map((c, i) => c + u[i] * a + v[i] * b));
    const a = ring(from), b = ring(to);
    this.face(a, colour); this.face(b, colour);
    for (let i = 0; i < 4; i++) this.face([a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]], colour);
  }

  /** A little lump: leaves and flowers. */
  gem(x, y, z, r, colour) {
    const ring = [[r, 0], [0, r], [-r, 0], [0, -r]].map(([a, b]) => [x + a, y, z + b]);
    for (const top of [r, -r]) ring.forEach((p, i) => this.face([p, ring[(i + 1) % 4], [x, y + top, z]], colour));
  }

  /**
   * Rows of boards, stones or slates. `spot(u, v)` puts a point of the wall into
   * space, `ends(v)` are its ends at the height v, `holes` are outlines to leave out.
   */
  rows({ spot, from, to, ends, holes = [], row, piece, colours, seam, gap = 0.028, seed = 0, turns = [] }) {
    const cuts = new Set([from, to, ...turns, ...holes.flat().map((p) => p[1]).filter((v) => v > from && v < to)]);
    for (let v = from; v < to - 0.001; v += row) { cuts.add(v); cuts.add(Math.min(to, v + gap)); }
    const at = [...cuts].sort((a, b) => a - b);
    for (let i = 1; i < at.length; i++) {
      const a = at[i - 1], b = at[i], middle = (a + b) / 2;
      if (b - a < 0.0005) continue;
      const n = Math.floor((middle - from) / row), dark = middle - from - n * row < gap;
      const open = holes.filter((h) => Math.min(...h.map((p) => p[1])) < middle && Math.max(...h.map((p) => p[1])) > middle)
        .map((h) => [span(h, a), span(h, b)]).sort((p, q) => p[0][0] - q[0][0]);
      const low = [ends(a)[0], ...open.flatMap((o) => o[0]), ends(a)[1]], high = [ends(b)[0], ...open.flatMap((o) => o[1]), ends(b)[1]];
      for (let k = 0; k < low.length; k += 2) {
        const quad = (l0, l1, r0, r1, colour) => this.face([spot(l0, a), spot(r0, a), spot(r1, b), spot(l1, b)], colour);
        if (dark) { quad(low[k], high[k], low[k + 1], high[k + 1], seam); continue; }
        let [l0, l1] = [low[k], high[k]], j = 0;
        const last = Math.min(low[k + 1], high[k + 1]), tone = (m) => colours[Math.floor(chance(seed + n * 31 + k * 7 + m) * colours.length)];
        for (let u = Math.max(l0, l1) + piece * (0.25 + chance(seed + n * 17 + k)); u < last - piece * 0.25; u += piece * (0.7 + chance(seed + n * 13 + j) * 0.6), j++) {
          quad(l0, l1, u - gap / 2, u - gap / 2, tone(j));
          quad(u - gap / 2, u - gap / 2, u, u, seam);
          l0 = l1 = u;
        }
        quad(l0, l1, low[k + 1], high[k + 1], tone(j));
      }
    }
  }

  geometry() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.at), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.paint), 4));
    return g;
  }
}

/** Left and right end of a convex outline at the height v. */
function span(shape, v) {
  const xs = shape.flatMap(([x, y], i) => {
    const [X, Y] = shape[(i + 1) % shape.length];
    if (Math.min(y, Y) > v || Math.max(y, Y) < v) return [];
    return y === Y ? [x, X] : [x + ((X - x) * (v - y)) / (Y - y)];
  });
  return [Math.min(...xs), Math.max(...xs)];
}

/**
 * `foot` is how deep the stones reach below the floor, for uneven ground.
 * `closed` puts a door and panes in; the paintings page has its own, which open.
 */
export function hutGeometry({ width, depth, rise, front, back }, { foot = FOOT, closed = false } = {}) {
  const s = new Faces();
  const X = width / 2 + THICK, Z = depth / 2 + THICK, SLOPE = rise / (width / 2), RIDGE = HEIGHT + rise;
  const EAVES = HEIGHT - THICK * SLOPE, BASE = 0.5, under = (x) => RIDGE - Math.abs(x) * SLOPE;
  const wide = (v) => { const x = Math.min(X, (RIDGE - v) / SLOPE); return [-x, x]; };
  const holes = { front: [front.door, ...front.windows, front.attic].map(outline), back: [back.window, back.door].map(outline) };

  // Stones below, boards above.
  const boards = { from: BASE, row: 0.27, piece: 2.6, colours: BOARDS, seam: SEAM, gap: 0.03 };
  const stones = { from: -foot, to: BASE, row: (BASE + FOOT) / 3, piece: 0.62, colours: STONES, seam: JOINT, gap: 0.035 };
  const P = 0.08;
  [['front', Z, 1], ['back', -Z, -1]].forEach(([name, z, out], i) => {
    s.rows({ ...boards, to: RIDGE, turns: [EAVES], ends: wide, holes: holes[name], seed: 100 + i * 50, spot: (u, v) => [u, v, z] });
    s.rows({ ...stones, ends: () => [-X - P, X + P], holes: [holes[name][name === 'front' ? 0 : 1]], seed: 300 + i * 50, spot: (u, v) => [u, v, z + out * P] });
  });
  [-1, 1].forEach((side, i) => {
    s.rows({ ...boards, to: EAVES, ends: () => [-Z, Z], seed: 200 + i * 50, spot: (u, v) => [side * X, v, u] });
    s.rows({ ...stones, ends: () => [-Z - P, Z + P], seed: 400 + i * 50, spot: (u, v) => [side * (X + P), v, u] });
    s.box([side * X, side * (X + P + 0.03), BASE, BASE + 0.07, -Z - P, Z + P], STONES[2]);
    for (const z of [-Z, Z]) s.box([side * (X - 0.2), side * (X + 0.035), BASE + 0.07, EAVES + 0.02, z - Math.sign(z) * 0.2, z + Math.sign(z) * 0.035], POST);
  });
  for (const [z, door] of [[Z, front.door], [-Z, back.door]]) {
    const out = z + Math.sign(z) * (P + 0.03);
    for (const [a, b] of [[-X, door.x - door.w / 2], [door.x + door.w / 2, X]]) s.box([a, b, BASE, BASE + 0.07, z, out], STONES[2]);
  }

  // The roof: slates on top, boards below, and beams that carry it at both ends.
  const xe = X + 0.78, zf = Z + 1, zb = -Z - 0.55, T = 0.26 * Math.hypot(1, SLOPE), run = xe * Math.hypot(1, SLOPE);
  for (const side of [-1, 1]) {
    s.face([[0, RIDGE, zb], [0, RIDGE, zf], [side * xe, under(xe), zf], [side * xe, under(xe), zb]], '#8a623d');
    s.rows({
      from: 0, to: run, ends: () => [zb, zf], row: 0.52, piece: 0.95, colours: SLATES, seam: SLATE, gap: 0.035, seed: 500 + side * 40,
      spot: (u, v) => { const x = xe * (1 - v / run); return [side * x, under(x) + T, u]; },
    });
    s.box([side * (xe - 0.02), side * (xe + 0.05), under(xe) - 0.04, under(xe) + T + 0.01, zb, zf], POST);
    for (const [z, out] of [[zf, 0.07], [zb, -0.07]]) {
      const a = [[0, RIDGE - 0.07], [side * (xe + 0.05), under(xe + 0.05) - 0.07], [side * (xe + 0.05), under(xe + 0.05) + T + 0.05], [0, RIDGE + T + 0.05]];
      s.face(a.map(([x, y]) => [x, y, z + out]), TRIM);
      for (const [p, q] of [[0, 1], [1, 2], [2, 3]]) s.face([[...a[p], z], [...a[q], z], [...a[q], z + out], [...a[p], z + out]], TRIM);
    }
  }
  s.box([-0.17, 0.17, RIDGE + T - 0.07, RIDGE + T + 0.09, zb, zf], SLATE);
  for (const x of [0, -width / 4, width / 4, -X + 0.12, X - 0.12]) {
    const top = under(Math.abs(x) + 0.1) + 0.02;
    s.box([x - 0.1, x + 0.1, top - 0.26, top, Z - 0.02, zf - 0.14], POST);
    s.box([x - 0.1, x + 0.1, top - 0.26, top, zb + 0.14, -Z + 0.02], POST);
  }
  const flue = width * 0.27, cz = -depth * 0.2, stack = under(flue) + 0.05;
  for (const [y, w] of [[0.45, 0.285], [0.9, 0.3]]) s.box([flue - w, flue + w, stack + y, stack + y + 0.46, cz - w, cz + w], STONES[y === 0.45 ? 1 : 0]);
  // Its foot follows the slope and ends between slates and boards, or it would come through the ceiling.
  const ring = [[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]].map(([x, z]) => [flue + x, under(flue + x) + T / 2, cz + z]);
  ring.forEach((a, i) => { const b = ring[(i + 1) % 4]; s.face([a, b, [b[0], stack + 0.46, b[2]], [a[0], stack + 0.46, a[2]]], STONES[0]); });
  s.box([flue - 0.42, flue + 0.42, stack + 1.36, stack + 1.48, cz - 0.42, cz + 0.42], SLATE);

  // Front windows: frame, bars, shutters, geraniums.
  const IN = depth / 2 - 0.03, OUT = Z + 0.05;
  for (const o of [...front.windows, front.attic]) {
    const [a, b, B] = [o.x - o.w / 2, o.x + o.w / 2, 0.08], bar = (x0, x1, y0, y1, z0 = IN, z1 = OUT) => s.box([x0, x1, y0, y1, z0, z1], FRAME);
    bar(a - B, a + 0.02, o.sill - B, o.top + B); bar(b - 0.02, b + B, o.sill - B, o.top + B);
    bar(a, b, o.top - 0.02, o.top + B); bar(a - B, b + B, o.sill - B, o.sill + 0.02, IN - 0.08, OUT + 0.05);
    bar(o.x - 0.025, o.x + 0.025, o.sill, o.top, Z - 0.12, Z - 0.05);
    bar(a, b, (o.sill + o.top) / 2 - 0.025, (o.sill + o.top) / 2 + 0.025, Z - 0.12, Z - 0.05);
    if (closed) s.face([[a, o.sill, Z - 0.08], [b, o.sill, Z - 0.08], [b, o.top, Z - 0.08], [a, o.top, Z - 0.08]], GLASS, 0);
    if (o === front.attic) continue;
    for (const side of [-1, 1]) {
      const near = o.x + side * (o.w / 2 + B + 0.03), far = near + side * 0.55, y0 = o.sill - 0.05, y1 = o.top + 0.05;
      s.box([near, far, y0, y1, Z, Z + 0.06], RED);
      for (const [p, q] of [[0.08, 0.46], [0.54, 0.92]]) s.box([near + side * 0.09, far - side * 0.09, y0 + (y1 - y0) * p, y0 + (y1 - y0) * q, Z + 0.05, Z + 0.075], DARK);
    }
    s.box([a - 0.06, b + 0.06, o.sill - 0.34, o.sill - 0.1, Z, Z + 0.28], POST);
    for (let k = 0, n = 9; k < n; k++) {
      const x = a + 0.02 + ((b - a - 0.04) * k) / (n - 1), y = o.sill - 0.06, z = Z + 0.13 + (chance(k + 3) - 0.5) * 0.1;
      s.gem(x, y, z, 0.12, k % 2 ? '#5d8c4a' : '#6f9a5c');
      s.gem(x + 0.03, y + 0.1 + chance(k + 50) * 0.07, z + 0.06, 0.07, k % 3 === 1 ? '#ff6f61' : RED);
    }
  }

  // Front door: frame, steps, a lamp, and the board for the sign.
  const { w, h } = front.door;
  for (const side of [-1, 1]) s.box([side * w / 2, side * (w / 2 + 0.15), 0, h + 0.15, IN, Z + 0.13], POST);
  s.box([-w / 2, w / 2, h, h + 0.15, IN, Z + 0.13], POST);
  s.box([-w / 2 - 0.4, w / 2 + 0.4, -foot, 0, Z - THICK, Z + 0.62], STONES[0]);
  s.box([-w / 2 - 0.62, w / 2 + 0.62, -foot, -FOOT / 2, Z, Z + 1.05], STONES[1]);
  s.box([w / 2 + 0.3, w / 2 + 0.36, 2.18, 2.22, Z, Z + 0.2], SLATE);
  s.box([w / 2 + 0.24, w / 2 + 0.42, 1.88, 2.14, Z + 0.09, Z + 0.27], '#f6e7bd', 0);
  s.box([w / 2 + 0.21, w / 2 + 0.45, 2.14, 2.19, Z + 0.06, Z + 0.3], SLATE);
  s.box([-SIGN.w / 2, SIGN.w / 2, SIGN.y - SIGN.h / 2, SIGN.y + SIGN.h / 2, Z, Z + SIGN.out], YELLOW, 0.5);
  if (closed) leaf(s, front.door, -w / 2, Z - 0.1);

  // Firewood along the right side, for the marmot's sake.
  const deep = 0.55, z0 = -Z + 0.5, z1 = Z - 0.9;
  s.box([X, X + deep - 0.05, -foot, 1.32, z0, z1], '#5b3d26');
  for (let j = 0; j < 6; j++) {
    for (let z = z0 + 0.14 + (j % 2) * 0.135, k = 0; z < z1 - 0.1; z += 0.275, k++) {
      const r = 0.125 + chance(k + j * 40) * 0.02, y = -FOOT + 0.14 + j * 0.265;
      s.face(Array.from({ length: 7 }, (_, i) => [X + deep + chance(k + j * 23) * 0.06, y + Math.sin((i / 7) * 6.283) * r, z + Math.cos((i / 7) * 6.283) * r]), ['#d9b07a', '#cfa169', '#e2bd8b'][Math.floor(chance(k * 3 + j) * 3)]);
    }
  }
  return s.geometry();
}
const SIGN = { w: 2.1, h: 0.52, y: 3.12, out: 0.07 };
/** The lettering of the yellow board above the front door. `ready` is called when the font is there. */
export function hutSign({ depth }, ready) {
  const c = document.createElement('canvas');
  c.width = 840; c.height = 208;
  const g = c.getContext('2d'), map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const draw = () => {
    g.fillStyle = YELLOW; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 150px Hind, sans-serif'; g.fillText('Gallery', c.width / 2, c.height / 2 + 12);
    map.needsUpdate = true;
  };
  draw();
  document.fonts?.load('700 150px Hind').then(() => { draw(); ready?.(); }).catch(() => {});
  const board = new Mesh(new PlaneGeometry(SIGN.w, SIGN.h), new MeshBasicMaterial({ map }));
  board.position.set(0, SIGN.y, depth / 2 + THICK + SIGN.out + 0.01);
  return board;
}

/** A plank door from the hinge at x to the right, with the yellow diamond of the hiking trails. */
function leaf(s, { w, h }, x, z) {
  for (let k = 0; k < 6; k++) s.box([x + (w * k) / 6 + 0.006, x + (w * (k + 1)) / 6 - 0.006, 0.02, h - 0.01, z - 0.035, z + 0.035], k % 2 ? '#8a5d38' : '#946540');
  s.box([x + 0.01, x + w - 0.01, 0.03, h - 0.02, z - 0.028, z + 0.028], SEAM);
  for (const y of [0.3, h - 0.42]) for (const side of [-1, 1]) s.box([x + 0.05, x + w - 0.05, y, y + 0.13, z, z + side * 0.055], POST);
  for (const side of [-1, 1]) {
    const diamond = (r, off, colour) => s.face([[-r * 1.5, 0], [0, -r], [r * 1.5, 0], [0, r]].map(([a, b]) => [x + w / 2 + a, 1.62 + b, z + side * off]), colour, 0.5);
    diamond(0.2, 0.04, '#000000'); diamond(0.165, 0.045, YELLOW);
    s.box([x + w - 0.17, x + w - 0.11, 0.98, 1.16, z, z + side * 0.09], SLATE);
  }
}
export function doorGeometry(door) {
  const s = new Faces();
  leaf(s, door, 0, 0);
  return s.geometry();
}

/** An easel with an empty canvas. A picture on it lies in the plane CANVAS. */
export const CANVAS = { y: 1.42, z: 0.12, tilt: -0.16, w: 1.15, h: 0.95 };
export function easelGeometry({ w, h } = CANVAS) {
  const s = new Faces(), t = Math.tan(-CANVAS.tilt), z = (y) => CANVAS.z - (y - CANVAS.y) * t;
  for (const side of [-1, 1]) s.beam([side * 0.52, 0, z(0) - 0.08], [side * 0.09, 2.15, z(2.15) - 0.08], 0.03, TRIM);
  s.beam([0, 0, -0.75], [0, 2, z(2) - 0.11], 0.03, POST);
  const y0 = CANVAS.y - h / 2, y1 = CANVAS.y + h / 2;
  s.beam([-0.56, y0 - 0.05, z(y0) + 0.005], [0.56, y0 - 0.05, z(y0) + 0.005], 0.055, TRIM);
  const corner = (x, y, off) => [x, y, z(y) + off];
  for (const off of [0, -0.04]) s.face([corner(-w / 2, y0, off), corner(w / 2, y0, off), corner(w / 2, y1, off), corner(-w / 2, y1, off)], '#fbfaf5', 0.5);
  for (const x of [-w / 2, w / 2]) s.face([corner(x, y0, 0), corner(x, y1, 0), corner(x, y1, -0.04), corner(x, y0, -0.04)], '#d9d4c6');
  s.face([corner(-w / 2, y1, 0), corner(w / 2, y1, 0), corner(w / 2, y1, -0.04), corner(-w / 2, y1, -0.04)], '#d9d4c6');
  return s.geometry();
}

/**
 * The first view of the hut: from a little to the right, and far enough away for
 * all of it, the runner and the easel. The homepage ends with this picture, the paintings
 * page begins with it. `at(turn, tip)` is the place of the camera, in the hut's metres.
 */
export function overview({ width, depth, rise }, aspect) {
  const front = depth / 2 + THICK, ridge = HEIGHT + rise, v = new Vector3();
  const camera = new PerspectiveCamera(Math.min(58, 40 * Math.max(1, 1 / aspect) ** 0.6), aspect);
  const middle = new Vector3(0, ridge / 2 - 0.9, 0), corners = [[APPROACH[0][0], -FOOT - 0.5, front + WAIT + 0.5], [EASEL.x - 0.5, 0, front + EASEL.z]];
  for (const z of [-1, 1]) corners.push([0, ridge + 0.4, z * (front + 0.8)], ...[-1, 1].map((x) => [x * (width / 2 + 1), HEIGHT, z * front]));
  let far = 8;
  const at = (turn = 0, tip = 0, out = new Vector3()) => out.setFromSphericalCoords(far, Math.PI / 2 - 0.1 - tip, 0.46 + turn).add(middle);
  for (; far < 120; far += 0.25) {
    at(0, 0, camera.position);
    camera.lookAt(middle);
    camera.updateMatrixWorld();
    if (corners.every((p) => { v.set(...p).project(camera); return Math.abs(v.x) < 0.93 && Math.abs(v.y) < 0.9; })) break;
  }
  return { fov: camera.fov, middle, at };
}
