/**
 * The gallery: a hut in the mountains. The runner waits outside on the trail,
 * goes in by the front door and walks from painting to painting. The back door
 * stands open, so a marmot got in (three.js, loaded lazily). There are no buttons:
 * clicks walk, open doors and bring paintings closer, dragging looks around.
 * Where things hang: src/lib/gallery.js. The hut from outside: hut.js.
 *
 * It only draws when something changes.
 */
import {
  Box3, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial,
  MirroredRepeatWrapping, Path, PerspectiveCamera, PlaneGeometry, Raycaster, RepeatWrapping, Scene, ShaderMaterial, Shape, ShapeGeometry, SRGBColorSpace,
  TextureLoader, TubeGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { HEIGHT, THICK, hang, outline } from '../lib/gallery.js';
import { APPROACH, CANVAS, EASEL, FOOT, WAIT, chance, doorGeometry, easelGeometry, hutGeometry, hutSign, overview } from './hut.js';
import { Runner, loadProps, propMaterial } from './props.js';

const THEMES = {
  light: {
    wall: '#d5dfdf', lamp: '255,252,240', lampStrength: 1, corner: 'rgba(60,85,95,0.2)', skirting: '#f7f9f7',
    planks: ['#d8b184', '#d1a878', '#dfbb90', '#cba172'], seam: 'rgba(90,55,20,0.35)', floorLamp: 0.4,
    meadow: '#dbe6bd', contour: '#c79f74', sun: '#fff3d2', shadow: '#7f94bd', night: 0,
    snow: '#ffffff', rock: '#cfc8ba', forest: '#a9c68a',
    timber: '#b98a55', timberShade: '#8d6538', stone: '#d3d6d0', stoneShade: '#8f9a98', daylight: '255,250,226', daylightStrength: 0.5,
    glass: '#6d95a3', glassStrength: 0.42, shade: 0.24, done: '#d8232a', todo: '#ffffff', edge: '#3b3b36',
  },
  dark: {
    wall: '#1b3341', lamp: '255,214,150', lampStrength: 0.62, corner: 'rgba(3,10,16,0.55)', skirting: '#2c4a5a',
    planks: ['#4d3d30', '#463729', '#554435', '#403226'], seam: 'rgba(0,0,0,0.5)', floorLamp: 0.3,
    meadow: '#234b47', contour: '#35586a', sun: '#c9dbe2', shadow: '#0c1c2b', night: 1,
    snow: '#c4d6df', rock: '#50636c', forest: '#24473f',
    timber: '#6b4e33', timberShade: '#4b3623', stone: '#5a6b72', stoneShade: '#33454e', daylight: '150,195,225', daylightStrength: 0.2,
    glass: '#ffb45a', glassStrength: 0.7, shade: 0.42, done: '#ff5a52', todo: '#e9eef0', edge: '#08131b',
  },
};
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const shorter = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const mix = (a, b, t) => a + (b - a) * t;
export async function createGallery(canvas, { paintings, newest, models, contours, theme = 'light', calm = false, onnear, onplace }) {
  const plan = hang(paintings);
  const { width: W, depth: D, rise: RISE, front, back: { door, window: pane }, places } = plan;
  const RIDGE = HEIGHT + RISE, SLOPE = RISE / (W / 2), FRONT = D / 2 + THICK; // the front wall from outside
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 400);
  const uniforms = { uSun: { value: new Color() }, uShadow: { value: new Color() }, uLight: { value: new Vector3(-0.5, 0.75, 0.55).normalize() }, uNight: { value: 0 } };
  const paint = propMaterial(uniforms);
  let colours = THEMES[theme] ?? THEMES.light;

  // ---- painted surfaces ----------------------------------------------------------
  const painters = [];
  /** A texture that is painted again whenever the theme changes. `draw(g, w, h)` works in metres. */
  function painted(w, h, scale, draw) {
    const c = document.createElement('canvas');
    const k = Math.min(scale, 4096 / Math.max(w, h));
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    const texture = new CanvasTexture(c);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    const g = c.getContext('2d');
    painters.push(() => {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.scale(c.width / w, c.height / h);
      draw(g, w, h, c.width / w);
      texture.needsUpdate = true;
    });
    return texture;
  }
  const pool = (g, x, y, rx, ry, strength) => {
    g.save();
    g.translate(x, y);
    g.scale(rx, ry);
    const light = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [at, share] of [[0, 1], [0.45, 0.8], [0.75, 0.32], [1, 0]]) light.addColorStop(at, `rgba(${colours.lamp},${share * strength})`);
    g.fillStyle = light;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  const shade = (g, x0, y0, x1, y1, w, h) => {
    const dark = g.createLinearGradient(x0, y0, x1, y1);
    dark.addColorStop(0, colours.corner);
    dark.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = dark;
    g.fillRect(0, 0, w, h);
  };

  const wallOf = (name, long) => painted(long, name === 'back' || name === 'front' ? RIDGE : HEIGHT, 110, (g, w, h, k) => {
    g.fillStyle = colours.wall;
    g.fillRect(0, 0, w, h);
    if (name !== 'left') shade(g, 0, 0, 1.6, 0, w, h);
    if (name !== 'right') shade(g, w, 0, w - 1.6, 0, w, h);
    shade(g, 0, h, 0, h - 1.4, w, h);
    const own = places.filter((p) => p.wall === name);
    for (const p of own) pool(g, p.u, h - p.y - 0.12, p.w / 2 + 1.15, p.h / 2 + 1.15, colours.lampStrength);
    // The frame's shadow, thrown down by the lamp above it.
    for (const p of own) {
      g.save();
      g.shadowColor = 'rgba(10,25,35,0.6)'; g.shadowBlur = 0.16 * k; g.shadowOffsetY = 0.1 * k;
      g.fillStyle = '#000';
      g.fillRect(p.u - p.w / 2, h - p.y - p.h / 2, p.w, p.h);
      g.restore();
    }
    g.fillStyle = colours.skirting;
    g.fillRect(0, h - 0.13, w, 0.13);
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(0, h - 0.14, w, 0.012);
  });
  const floor = painted(W, D, 90, (g, w, h) => {
    const wide = 0.24;
    for (let j = 0, n = 0; j * wide < h; j++) {
      for (let x = -chance(j) * 2.4; x < w; x += 2.4, n++) {
        g.fillStyle = colours.planks[Math.floor(chance(n + 40) * colours.planks.length)];
        g.fillRect(x, j * wide, 2.41, wide + 0.01);
        g.fillStyle = colours.seam;
        g.fillRect(x, j * wide, 0.012, wide);
      }
      g.fillRect(0, j * wide, w, 0.012);
    }
    shade(g, 0, 0, 0, 1.3, w, h); shade(g, 0, h, 0, h - 1.3, w, h); shade(g, 0, 0, 1.1, 0, w, h); shade(g, w, 0, w - 1.1, 0, w, h);
    for (const p of places) pool(g, p.x + W / 2 + p.n[0] * 1, p.z + D / 2 + p.n[1] * 1, 1.5, 1.5, colours.floorLamp);
    // What falls in through the window and the open door.
    for (const [x, wide, far] of [[0, pane.w, 4.6], [door.x, door.w, 2.2]]) {
      const light = g.createLinearGradient(0, 0, 0, far);
      light.addColorStop(0, `rgba(${colours.daylight},${colours.daylightStrength})`);
      light.addColorStop(1, `rgba(${colours.daylight},0)`);
      g.fillStyle = light;
      g.beginPath();
      g.moveTo(w / 2 + x - wide / 2, 0); g.lineTo(w / 2 + x + wide / 2, 0);
      g.lineTo(w / 2 + x + wide / 2 + far * 0.35, far); g.lineTo(w / 2 + x - wide / 2 + far * 0.1, far);
      g.fill();
    }
  });
  const boards = painted(2.4, 2.4, 90, (g, w, h) => {
    for (let j = 0; j < 12; j++) {
      g.fillStyle = colours.planks[Math.floor(chance(j + 7) * colours.planks.length)];
      g.fillRect(0, j * 0.2, w, 0.21);
      g.fillStyle = colours.seam;
      g.fillRect(0, j * 0.2, w, 0.014);
    }
    g.fillStyle = 'rgba(60,35,10,0.22)';
    g.fillRect(0, 0, w, h);
  });
  boards.wrapS = boards.wrapT = RepeatWrapping;

  // ---- the room --------------------------------------------------------------------
  const plain = (colour) => new MeshBasicMaterial({ color: colour });
  const add = (geometry, material, x, y, z, turn = 0) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = turn;
    scene.add(mesh);
    return mesh;
  };
  /** A material whose colour follows the theme. */
  const themed = (name) => { const m = plain('#fff'); painters.push(() => m.color.set(colours[name])); return m; };
  const timber = themed('timber'), timberShade = themed('timberShade'), stone = themed('stone'), stoneShade = themed('stoneShade');
  const wood = [timberShade, timberShade, timber, timberShade, timber, timberShade];
  /** The back or front wall, up to the ridge, with its windows and doors. */
  function gable(openings) {
    // A little wider than the room, so that no daylight shows through in the corners.
    const a = W / 2 + 0.02, shape = new Shape([[-a, 0], [a, 0], [a, HEIGHT - 0.02 * SLOPE], [0, RIDGE], [-a, HEIGHT - 0.02 * SLOPE]].map((p) => new Vector2(...p)));
    shape.holes = openings.map((o) => new Path(outline(o).map((p) => new Vector2(...p))));
    const geometry = new ShapeGeometry(shape), at = geometry.attributes.position, uv = geometry.attributes.uv;
    for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / W + 0.5, at.getY(i) / RIDGE);
    return geometry;
  }
  const skin = (name, long) => new MeshBasicMaterial({ map: wallOf(name, long) });
  add(gable([pane, door]), skin('back', W), 0, 0, -D / 2);
  add(gable([front.door, ...front.windows, front.attic]), skin('front', W), 0, 0, D / 2, Math.PI);
  add(new PlaneGeometry(D + 0.04, HEIGHT), skin('left', D), -W / 2, HEIGHT / 2, 0, Math.PI / 2);
  add(new PlaneGeometry(D + 0.04, HEIGHT), skin('right', D), W / 2, HEIGHT / 2, 0, -Math.PI / 2);
  add(new PlaneGeometry(W, D).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: floor }), 0, 0, 0);

  // The roof, seen from below: boards on rafters.
  const slant = Math.atan(SLOPE), long = Math.hypot(1, SLOPE);
  for (const s of [-1, 1]) {
    const run = (W / 2) * long;
    const under = new PlaneGeometry(D, run);
    for (let i = 0, uv = under.attributes.uv; i < uv.count; i++) uv.setXY(i, uv.getX(i) * D / 2.4, uv.getY(i) * run / 2.4);
    const sheet = add(under.rotateX(Math.PI / 2).rotateY(Math.PI / 2), new MeshBasicMaterial({ map: boards }), s * W / 4, HEIGHT + RISE / 2 - 0.012, 0);
    sheet.rotation.z = -s * slant;
    const count = Math.round(D / 1.7);
    for (let k = 0; k < count; k++) {
      const rafter = add(new BoxGeometry(run, 0.2, 0.14), wood, s * W / 4, HEIGHT + RISE / 2 - 0.11 * long, -D / 2 + ((k + 0.5) / count) * D);
      rafter.rotation.z = -s * slant;
    }
  }
  add(new BoxGeometry(0.2, 0.26, D - 0.02), wood, 0, RIDGE - 0.2, 0);
  // The tall window: timber frame, bars, glass.
  const bar = (w, h, x, y, z = -D / 2 - 0.06, d = 0.16) => add(new BoxGeometry(w, h, d), wood, x, y, z);
  const { sill, shoulder, peak } = pane, a = pane.w / 2, B = 0.11;
  for (const x of [-a, -a / 3, a / 3, a]) bar(B, (Math.abs(x) === a ? shoulder : peak - Math.abs(x) * SLOPE) - sill, x, (sill + (Math.abs(x) === a ? shoulder : peak - Math.abs(x) * SLOPE)) / 2);
  bar(pane.w + B, B, 0, 2.75);
  bar(pane.w + 0.4, 0.09, 0, sill, -D / 2 + 0.06, 0.4);
  for (const s of [-1, 1]) bar(a * long + B, B, (s * a) / 2, (shoulder + peak) / 2).rotation.z = -s * slant;
  add(new ShapeGeometry(new Shape([[-a, sill], [a, sill], [a, shoulder], [0, peak], [-a, shoulder]].map((p) => new Vector2(...p)))), new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.07, depthWrite: false }), 0, 0, -D / 2 - 0.1);

  // The back door stands open. A doormat, and stones that lead out into the meadow.
  for (const s of [-1, 1]) bar(B, door.h, door.x + (s * door.w) / 2, door.h / 2);
  bar(door.w + B, B, door.x, door.h);
  const leaf = add(new BoxGeometry(door.w - 0.04, door.h - 0.06, 0.07).translate(-(door.w - 0.04) / 2, 0, 0), wood, door.x + door.w / 2 - 0.02, door.h / 2, -FRONT - 0.05);
  const mat = (x, z) => add(new PlaneGeometry(1.25, 0.75).rotateX(-Math.PI / 2), plain('#d8232a'), x, 0.008, z);
  mat(door.x, -D / 2 + 0.62); mat(0, D / 2 - 0.55);
  // The front windows from inside: timber as well.
  for (const o of [...front.windows, front.attic]) {
    const y = (o.sill + o.top) / 2, h = o.top - o.sill, z = D / 2 + 0.02;
    for (const s of [-1, 1]) bar(B, h + 0.2, o.x + (s * (o.w + 0.08)) / 2, y, z, 0.12);
    bar(o.w + 0.2, B, o.x, o.top + 0.04, z, 0.12);
    bar(o.w + 0.4, 0.09, o.x, o.sill - 0.03, z - 0.06, 0.26);
    bar(0.06, h, o.x, y, D / 2 + 0.08, 0.06); bar(o.w, 0.06, o.x, y, D / 2 + 0.08, 0.06);
  }
  for (let k = 0; k < 6; k++) add(new CylinderGeometry(0.42 - k * 0.015, 0.46, 0.1, 7), [stoneShade, stone, stoneShade], door.x - 0.2 + Math.sin(k * 1.1) * 0.35 - k * 0.3, -FOOT + 0.05, -D / 2 - 0.95 - k * 1.05, k);

  // ---- the hut from outside --------------------------------------------------------
  // A little further away than it is, or thin edges of the shutters shine through the wall inside.
  const outer = propMaterial(uniforms);
  outer.polygonOffset = true; outer.polygonOffsetFactor = 1; outer.polygonOffsetUnits = 1;
  scene.add(new Mesh(hutGeometry(plan), outer));
  // The front door opens by itself, into the room.
  const hinge = new Group();
  hinge.position.set(-front.door.w / 2, 0, D / 2 + THICK * 0.6);
  hinge.add(new Mesh(doorGeometry(front.door), paint));
  scene.add(hinge);
  // Its windows can be seen through from both sides, but only the outside shines.
  const glazing = new MeshBasicMaterial({ transparent: true, depthWrite: false });
  painters.push(() => { glazing.color.set(colours.glass); glazing.opacity = colours.glassStrength; });
  for (const o of [...front.windows, front.attic]) add(new PlaneGeometry(o.w, o.top - o.sill), glazing, o.x, (o.sill + o.top) / 2, FRONT - 0.09);
  scene.add(hutSign(plan, () => invalidate()));
  // The shadow it throws on the meadow: the outline of its corners along the light.
  {
    const { x: lx, y: ly, z: lz } = uniforms.uLight.value, X = W / 2 + THICK, corners = [];
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (const [w, y] of [[X, 0], [X + 0.8, HEIGHT - 0.8 * SLOPE], [0, RIDGE + 0.3]]) {
      const up = y + FOOT;
      corners.push([x * w - (lx / ly) * up, z * (FRONT + (y ? 0.7 : 0)) - (lz / ly) * up]);
    }
    corners.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list) => {
      const out = [];
      for (const p of list) {
        while (out.length > 1 && (out.at(-1)[0] - out.at(-2)[0]) * (p[1] - out.at(-2)[1]) - (out.at(-1)[1] - out.at(-2)[1]) * (p[0] - out.at(-2)[0]) <= 0) out.pop();
        out.push(p);
      }
      return out.slice(0, -1);
    };
    const hull = [...half(corners), ...half([...corners].reverse())];
    const dark = new MeshBasicMaterial({ color: '#0b2230', transparent: true, depthWrite: false });
    painters.push(() => { dark.opacity = colours.shade; });
    add(new ShapeGeometry(new Shape(hull.map(([x, z]) => new Vector2(x, -z)))).rotateX(-Math.PI / 2), dark, 0, -FOOT + 0.015, 0);
  }

  // ---- outside: a meadow and mountains -----------------------------------------------
  const meadow = painted(120, 48, 16, (g, w, h) => {
    g.fillStyle = colours.meadow;
    g.fillRect(0, 0, w, h);
    if (!map) return;
    const c = document.createElement('canvas');
    c.width = 1920; c.height = 768;
    const m = c.getContext('2d');
    try { m.drawImage(map, 0, 0, c.width, c.height); } catch { return; } // the meadow does without lines
    m.globalCompositeOperation = 'source-in';
    m.fillStyle = colours.contour;
    m.fillRect(0, 0, c.width, c.height);
    g.drawImage(c, 0, 0, w, h);
  });
  meadow.wrapS = meadow.wrapT = MirroredRepeatWrapping;
  meadow.repeat.set(3.5, 8.75);
  add(new PlaneGeometry(420, 420).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: meadow }), 0, -FOOT, 0);

  let map = null;
  const ranges = [];
  /** Cones with bent edges: summits with snow, and firs. */
  function range(list) {
    const at = [], kind = [];
    list.forEach(({ x, z, r, h, fir }, m) => {
      const sides = fir ? 6 : 9, rows = fir ? 1 : 5;
      const point = (i, j) => {
        const n = m * 97 + (i % sides) * 13 + j * 7, up = j / rows;
        if (j === rows) return [x, h - FOOT, z];
        const a = ((i % sides) / sides) * 2 * Math.PI + (fir ? m : (chance(n) - 0.5) * 0.5), out = r * (1 - up) ** 1.15 * (fir ? 1 : 0.78 + chance(n + 3) * 0.44);
        return [x + Math.cos(a) * out, up * h * (j && !fir ? 0.9 + chance(n + 5) * 0.2 : 1) - FOOT + (fir ? 0.4 : 0), z + Math.sin(a) * out];
      };
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < sides; i++) {
          const a = point(i, j), b = point(i + 1, j), c = point(i + 1, j + 1), d = point(i, j + 1);
          for (const t of j === rows - 1 ? [[a, b, c]] : [[a, b, c], [a, c, d]]) {
            at.push(...t.flat());
            const level = (t[0][1] + t[1][1] + t[2][1]) / 3 / h;
            kind.push(fir || level < 0.2 ? 'forest' : level < 0.42 + chance(i + m * 5) * 0.12 ? 'rock' : 'snow');
          }
        }
      }
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array((at.length / 3) * 4).fill(1), 4));
    scene.add(new Mesh(geometry, paint));
    ranges.push(() => {
      const c = new Color(), data = geometry.attributes.color;
      kind.forEach((name, f) => { c.set(colours[name]); for (let v = 0; v < 3; v++) data.setXYZW(f * 3 + v, c.r, c.g, c.b, 1); });
      data.needsUpdate = true;
    });
  }
  range([
    // Mountains all around, and a slope behind the hut, close enough to fill the window.
    ...Array.from({ length: 36 }, (_, i) => {
      const a = ((i + chance(i) * 0.6) / 36) * 2 * Math.PI, far = 112 + chance(i + 20) * 30;
      return { x: Math.sin(a) * far, z: Math.cos(a) * far, r: 15 + chance(i + 9) * 7, h: 12 + chance(i + 31) * 13 };
    }),
    ...[[-34, 24, 21], [-13, 22, 25], [9, 25, 31], [31, 22, 22], [52, 24, 26], [-56, 24, 27]].map(([x, r, h], i) => ({ x, z: -54 - chance(i + 3) * 8, r, h })),
    ...Array.from({ length: 16 }, (_, i) => ({ x: (chance(i + 200) - 0.5) * 34, z: -D / 2 - 13 - chance(i + 220) * 12, r: 0.9 + chance(i) * 0.5, h: 2.2 + chance(i + 7) * 1.6, fir: true })),
    ...Array.from({ length: 34 }, (_, i) => {
      const s = i % 2 ? 1 : -1;
      return { x: s * (W / 2 + 3.6 + chance(i + 60) * 22), z: 1 - chance(i + 80) * 32, r: 0.9 + chance(i) * 0.6, h: 2.8 + chance(i + 7) * 2.6, fir: true };
    }),
    // In front only far away, where they never stand between the visitor and the hut.
    ...Array.from({ length: 44 }, (_, i) => {
      const a = (chance(i + 300) - 0.5) * 2.7, far = 34 + chance(i + 340) * 34;
      return { x: Math.sin(a) * far, z: FRONT + Math.cos(a) * far, r: 1 + chance(i) * 0.6, h: 3 + chance(i + 7) * 2.8, fir: true };
    }),
  ]);

  // The trail from the homepage: it ends at the front door. Red is behind the runner, white lies ahead.
  const way = new CatmullRomCurve3([[30, 66], [10, 47], [-9, 32], [-6.5, 19], [1, 11.2], ...APPROACH].map(([x, z]) => new Vector3(x, 0, FRONT + z)));
  const tread = { uDone: { value: new Color() }, uTodo: { value: new Color() }, uEdge: { value: new Color() }, uProgress: { value: 0 } };
  painters.push(() => { tread.uDone.value.set(colours.done); tread.uTodo.value.set(colours.todo); tread.uEdge.value.set(colours.edge); });
  for (const [radius, colour, up] of [[0.27, 'uEdge', 0], [0.21, 'vUv.x < uProgress ? uDone : uTodo', 0.035]]) {
    const tube = new Mesh(new TubeGeometry(way, 160, radius, 6), new ShaderMaterial({
      uniforms: tread,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uDone, uTodo, uEdge; uniform float uProgress; varying vec2 vUv;
        void main() { gl_FragColor = vec4(${colour}, 1.0);
        #include <colorspace_fragment>
        }`,
    }));
    tube.scale.y = 0.3;
    tube.position.y = -FOOT + up;
    scene.add(tube);
  }

  // The easel by the door carries the newest painting, or an empty canvas.
  const easel = new Group(), format = newest?.ratio ?? CANVAS.w / CANVAS.h;
  const sheet = format > 1 ? { w: CANVAS.w, h: CANVAS.w / format } : { w: 1.1 * format, h: 1.1 };
  easel.position.set(EASEL.x, -FOOT, FRONT + EASEL.z);
  easel.rotation.y = EASEL.turn;
  easel.add(new Mesh(easelGeometry(sheet), paint));
  scene.add(easel);

  // ---- paintings, their lamps and labels ------------------------------------------------
  const black = plain('#0b0b0b'), brass = plain('#d9a520'), targets = [], pictures = [];
  const loader = new TextureLoader();
  /** Shows a picture on a surface as soon as it is there. */
  const show = (mesh, src) => {
    if (!src || mesh.userData.src === src) return;
    mesh.userData.src = src;
    loader.load(src, (texture) => {
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 8;
      mesh.material.map?.dispose();
      mesh.material = new MeshBasicMaterial({ map: texture });
      invalidate();
    });
  };
  places.forEach((p, i) => {
    const { title, facts, src } = paintings[i];
    const put = (geometry, material, right, up, off) => add(geometry, material, p.x + p.r[0] * right + p.n[0] * off, p.y + up, p.z + p.r[1] * right + p.n[1] * off, p.turn);
    const frame = put(new BoxGeometry(p.w + 0.1, p.h + 0.1, 0.07), black, 0, 0, 0.035);
    const picture = put(new PlaneGeometry(p.w, p.h), plain('#f6f3ea'), 0, 0, 0.074);
    frame.userData.i = picture.userData.i = i;
    targets.push(frame, picture);
    pictures.push(picture);
    show(picture, src);
    put(new BoxGeometry(0.03, 0.03, 0.34), black, 0, p.h / 2 + 0.36, 0.17);
    put(new CylinderGeometry(0.045, 0.045, Math.min(0.9, p.w * 0.6), 10).rotateZ(Math.PI / 2), brass, 0, p.h / 2 + 0.33, 0.34);
    if (title) {
      const label = painted(1.04, 0.38, 600, (g, w, h) => {
        g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#000'; g.lineWidth = 0.014; g.strokeRect(0.007, 0.007, w - 0.014, h - 0.014);
        // Letters are set in hundredths: canvas fonts below one pixel do not work.
        g.save(); g.scale(0.01, 0.01); g.fillStyle = '#000';
        g.font = '700 11px Hind, sans-serif'; g.fillText(title, 5, 14.5, 94);
        g.font = '400 6.8px Hind, sans-serif';
        const lines = [];
        for (const word of (facts ?? '').split(' ')) {
          const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
          if (lines.length && g.measureText(longer).width <= 94) lines[lines.length - 1] = longer;
          else lines.push(word);
        }
        lines.slice(0, 2).forEach((line, k) => g.fillText(line, 5, 24.5 + k * 8.2, 94));
        g.restore();
      });
      put(new PlaneGeometry(1.04, 0.38), new MeshBasicMaterial({ map: label }), 0, -p.h / 2 - 0.35, 0.012);
    }
  });
  const latest = new Mesh(new PlaneGeometry(sheet.w, sheet.h), plain('#fbfaf5'));
  latest.position.set(0, CANVAS.y, CANVAS.z + 0.006);
  latest.rotation.x = CANVAS.tilt;
  if (newest) { easel.add(latest); show(latest, newest.src); }

  // ---- who is here ------------------------------------------------------------------------
  const soft = painted(1, 1, 96, (g) => {
    const dark = g.createRadialGradient(0.5, 0.5, 0, 0.5, 0.5, 0.5);
    dark.addColorStop(0, 'rgba(25,20,15,0.5)'); dark.addColorStop(0.5, 'rgba(25,20,15,0.26)'); dark.addColorStop(1, 'rgba(25,20,15,0)');
    g.fillStyle = dark;
    g.fillRect(0, 0, 1, 1);
  });
  const under = (rx, rz, x, z, y = 0) => {
    const mesh = add(new CircleGeometry(1, 24).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false }), x, y + 0.014, z);
    mesh.scale.set(rx, 1, rz);
    return mesh;
  };
  under(0.95, 0.75, easel.position.x + 0.1, easel.position.z - 0.25, -FOOT);
  // The runner waits on the trail, a few steps before the door.
  const path = way.getSpacedPoints(100).map((p) => [p.x, p.z]);
  const start = path.findLastIndex(([, z]) => z > FRONT + WAIT);
  const me = { x: path[start][0], z: path[start][1], y: -FOOT, heading: Math.atan2(-path[start][0], FRONT - path[start][1]), stride: 0, effort: 0 };
  const mine = under(0.5, 0.42, me.x, me.z);
  // Things to walk around: x, z, radius.
  const solid = [];
  let runner = null;
  const ready = loadProps(models, paint).then((props) => {
    const stand = (name, x, z, turn, r, scale = 1) => {
      const model = props.copy(name);
      model.position.set(x, 0, z);
      model.rotation.y = turn;
      model.scale.setScalar(scale);
      scene.add(model);
      solid.push([x, z, r]);
      return model;
    };
    runner = new Runner(props.copy('runner'));
    scene.add(runner.group);
    // The marmot came in through the open door. The other one keeps watch outside.
    stand('marmot', door.x - 0.4, -D / 2 + 0.5, -0.75, 0.55, 1.15);
    under(0.4, 0.36, door.x - 0.4, -D / 2 + 0.5);
    stand('marmot', -0.75, -D / 2 - 4.2, 0.5, 0, 1.3).position.y = -FOOT + 0.55;
    add(new CylinderGeometry(0.5, 0.95, 0.6, 7), [stoneShade, stone, stoneShade], -0.75, -FOOT + 0.27, -D / 2 - 4.2, 0.4);
    invalidate();
  }).catch((error) => console.warn('Figures not available.', error));

  // Where a click on the floor leads: the yellow diamond of the hiking trails.
  const mark = new Group();
  for (const [r, colour, y] of [[0.17, '#000000', 0.012], [0.13, '#ffc800', 0.016]]) {
    const diamond = new Mesh(new ShapeGeometry(new Shape([[-r * 1.5, 0], [0, -r], [r * 1.5, 0], [0, r]].map((p) => new Vector2(...p)))).rotateX(-Math.PI / 2), plain(colour));
    diamond.position.y = y;
    mark.add(diamond);
  }
  scene.add(mark);

  // ---- walking --------------------------------------------------------------------------------
  // `yaw` is where the visitor looks inside: 0 is the back wall, positive further left.
  // `route` leads through a door, `goal` is the last point of a walk.
  const GATES = { front: { x: 0, z: FRONT, out: 1 }, back: { x: door.x + 0.25, z: -FRONT, out: -1 } };
  // `trip` is on while he leaves and the camera follows him.
  let where = 'outside', gate = GATES.front, trip = false, route = [], goal = null, chosen = null, closer = false, near = null;
  let yaw = 0, look = 0, tip = 0, swing = 0, push = 0, hover = null, crumbs = [];
  const held = new Set();
  const EDGE = 0.55, inside = (x, z) => [clamp(x, -W / 2 + EDGE, W / 2 - EDGE), clamp(z, -D / 2 + EDGE, D / 2 - EDGE)];
  const ahead = (a) => [-Math.sin(a), -Math.cos(a)];
  const indoors = ({ x, z }) => Math.abs(x) < W / 2 + THICK && Math.abs(z) < FRONT;
  /** The floor, two steps at the front door, the meadow. */
  const level = ({ x, z }) => (indoors({ x, z }) ? 0 : z < 0 || Math.abs(x) > 1.4 || z > FRONT + 1.05 ? -FOOT : z < FRONT + 0.62 ? 0 : -FOOT / 2);
  const towards = (i) => Math.atan2(places[i].n[0], places[i].n[1]);

  /** The way in or out: along the trail and through the front door, or out at the back and past the firewood. */
  function through(inwards) {
    if (gate === GATES.back) {
      const { x, z } = gate, side = W / 2 + THICK + 1.3;
      return [[x, z + 1.1], [x, z - 0.7], [x - 0.2, z - 1.9], [side - 0.5, z - 1.9], [side, z - 0.8], [side, FRONT + 0.6]];
    }
    const step = [0, FRONT + 0.8], sill = [0, D / 2 - 0.9];
    const at = me.z < FRONT + 0.8 ? path.length : path.reduce((best, p, i) => (Math.hypot(p[0] - me.x, p[1] - me.z) < Math.hypot(path[best][0] - me.x, path[best][1] - me.z) ? i : best), 0);
    if (inwards) return [...path.slice(at + 1), ...(me.z > FRONT ? [step] : []), ...(me.z > sill[1] ? [sill] : [])];
    return [...(me.z < sill[1] ? [sill] : []), ...(me.z < step[1] ? [step] : []), ...path.slice(start + 1, at).reverse()];
  }

  function walk(dt) {
    let dx = 0, dz = 0, pace = 0, back = 1, facing = me.heading;
    while (route.length && Math.hypot(route[0][0] - me.x, route[0][1] - me.z) < 0.4) route.shift();
    const next = route[0] ?? goal, turn = held.has('left') - held.has('right');
    if (where === 'outside' && turn) look = clamp(look - turn * dt, ...ORBIT);
    if (where === 'inside' && !route.length && held.size) {
      const on = held.has('up') - held.has('down');
      yaw += turn * 1.9 * dt;
      [dx, dz] = ahead(yaw).map((v) => v * on);
      pace = on > 0 ? 3 : on < 0 ? 1.8 : 0;
      back = on < 0 ? -1 : 1;
      facing = yaw + Math.PI;
    } else if (next) {
      const stops = [[me.x, me.z], ...route, ...(goal ? [goal] : [])];
      const left = stops.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - stops[i][0], p[1] - stops[i][1]), 0);
      if (left < 0.04) goal = null;
      else {
        [dx, dz] = [next[0] - me.x, next[1] - me.z];
        pace = Math.min(clamp(1.6 + left * 0.8, 1.6, trip && gate === GATES.back ? 5.4 : 4.4), left / Math.max(dt, 0.001));
        facing = Math.atan2(dx, dz);
      }
    } else if (chosen !== null) facing = towards(chosen) + Math.PI;
    if (pace) {
      const long = Math.hypot(dx, dz) || 1;
      let [x, z] = [me.x + (dx / long) * pace * dt, me.z + (dz / long) * pace * dt];
      if (where === 'inside' && !route.length) {
        for (const [sx, sz, r] of solid) {
          const ox = x - sx, oz = z - sz, far = Math.hypot(ox, oz);
          if (far < r) { const a = Math.atan2(oz, ox) + 0.04; x = sx + Math.cos(a) * r; z = sz + Math.sin(a) * r; }
        }
        // Against a door: out.
        const exit = !held.size || Math.abs(z) < D / 2 - EDGE ? null : dz > 0.6 && Math.abs(x) < front.door.w / 2 ? GATES.front : dz < -0.6 && Math.abs(x - door.x) < door.w / 2 ? GATES.back : null;
        if (exit) { leave(exit); return true; }
        [x, z] = inside(x, z);
      }
      const step = Math.hypot(x - me.x, z - me.z);
      me.x = x; me.z = z;
      me.stride += (back * step) / 2.1;
      if (trip && !(Math.hypot(x - crumbs.at(-1)?.x, z - crumbs.at(-1)?.z) < 0.2)) crumbs.push({ x, z });
      // Something is in the way of the last bit.
      if (!route.length && goal && step < pace * dt * 0.05) goal = null;
    }
    const strength = pace ? clamp(pace / 5, 0.42, 0.85) : 0;
    me.effort += (strength - me.effort) * (1 - Math.exp(-dt * 9));
    if (!pace && me.effort < 0.02) me.effort = 0;
    me.y += (level(me) - me.y) * (1 - Math.exp(-dt * 14));
    const off = shorter(facing - me.heading);
    me.heading += Math.abs(off) < 0.01 ? off : off * (1 - Math.exp(-dt * 10));
    return pace > 0 || held.size > 0 || me.effort > 0 || Math.abs(off) > 0.01;
  }

  /** The painting in front of the runner, if there is one. */
  function closest() {
    if (chosen !== null) return chosen;
    if (where === 'outside' || route.length) return null;
    const [fx, fz] = ahead(yaw);
    let best = null, least = 1.5;
    places.forEach((p, i) => {
      const x = me.x - p.x, z = me.z - p.z;
      const out = x * p.n[0] + z * p.n[1], along = Math.abs(x * p.r[0] + z * p.r[1]);
      if (fx * p.n[0] + fz * p.n[1] < -0.6 && out > 0 && out < 3 && along < p.w / 2 + 0.7 && along < least) { least = along; best = i; }
    });
    return best;
  }

  // ---- camera ----------------------------------------------------------------------------------
  // `eye` and `lens` glide after `want` and `wish`.
  const eye = new Vector3(), want = new Vector3(), v = new Vector3();
  const lens = { yaw: 0, pitch: 0, fov: 40 }, wish = { ...lens }, ORBIT = [-1.6, 0.65];
  let tall = 1, wide = 1, first = true, view = overview(plan, 2), place = 'outside';
  function lookAt(x, y, z) {
    x -= want.x; y -= want.y; z -= want.z;
    wish.yaw = Math.atan2(-x, -z);
    wish.pitch = Math.atan2(y, Math.hypot(x, z));
  }
  /** In front of a picture: far enough away for `w` by `h` metres. If the room is too short, the lens does the rest. */
  function face({ x, y, z, n }, w, h, most = 99) {
    const half = Math.max(h / 2, w / 2 / camera.aspect), away = Math.min(most, half / Math.tan((21 * Math.PI) / 180));
    want.set(x + n[0] * away, y, z + n[1] * away);
    lookAt(x, y, z);
    wish.yaw += look; wish.pitch += tip;
    wish.fov = (2 * Math.atan(half / away) * 180) / Math.PI;
  }
  const within = (p) => p.set(clamp(p.x, -W / 2 + 0.3, W / 2 - 0.3), p.y, clamp(p.z, -D / 2 + 0.3, D / 2 - 0.3));
  function direct() {
    if (trip) {
      // In his footsteps, a few metres behind him, with the eyes on the way.
      const from = crumbs[Math.max(0, crumbs.length - 16)] ?? me, next = crumbs[Math.max(0, crumbs.length - 16) + 7] ?? me;
      want.set(from.x, level(from) + 1.95, from.z);
      if (indoors(from)) within(want);
      lookAt(next.x, want.y - 0.15, next.z);
      wish.fov = lensInside();
    } else if (where === 'outside' && closer) {
      const n = [Math.sin(easel.rotation.y), Math.cos(easel.rotation.y)];
      face({ x: easel.position.x + n[0] * CANVAS.z, y: easel.position.y + CANVAS.y, z: easel.position.z + n[1] * CANVAS.z, n }, sheet.w * 1.15, sheet.h * 1.15);
    } else if (where === 'outside') {
      view.at(look, tip, want);
      lookAt(...view.middle);
      wish.fov = view.fov;
    } else if (chosen !== null && !goal && !route.length) {
      const p = places[chosen], most = (p.n[0] ? W : D) - 0.4;
      if (closer) face(p, p.w + 0.32, p.h + 0.32, most);
      else face({ ...p, y: p.y - 0.1 }, p.w + 0.6, p.h + 1.4, most);
    } else {
      // Over his left shoulder, so that he does not stand in the picture. Over the right one towards the front, or he would hide the door.
      const [x, z] = ahead(yaw), back = 3.2, shoulder = 1 - 2 * smooth((z - 0.3) / 0.5);
      const aside = me.z > D / 2 - 1.5 ? 0 : shoulder * (camera.aspect < 1 ? 0.55 : 0.8);
      want.set(me.x - x * back + z * aside, me.y + 2.05, me.z - z * back - x * aside);
      if (me.z < D / 2 - 0.4) within(want);
      wish.yaw = yaw; wish.pitch = tip - 0.07; wish.fov = lensInside();
    }
    // The camera has to use the door as well: first in line with it, then through.
    const here = indoors(eye);
    if (!first && !calm && here !== indoors(want)) {
      const lined = 1 - clamp((Math.hypot(eye.x - gate.x, eye.y - 1.7) - 0.15) / 0.5);
      want.set(gate.x, 1.7, gate.z + gate.out * (here ? mix(-1.4, 1.6, lined) : mix(1.4, -1.6, lined)));
    }
  }
  /** Wider on an upright screen, or there would be only a slit of the room to see. */
  const lensInside = () => 54 * Math.min(1.55, Math.max(1, 1.25 / camera.aspect) ** 0.5);

  let waiting = 0, last = 0, alive = true, seen = true;
  function frame(now) {
    waiting = 0;
    if (!alive || !seen || wide < 2) { last = 0; return; }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    let busy;
    if (calm && !held.size) {
      // Reduced motion: be there at once.
      if (goal) [me.x, me.z] = goal;
      if (chosen !== null) me.heading = towards(chosen) + Math.PI;
      route = []; goal = null;
      me.effort = 0; me.y = level(me);
      busy = false;
    } else busy = walk(dt);
    // From the trail, or from in front of the open door, the camera flies on to the view of the whole hut.
    if (trip && (!goal || (gate === GATES.back ? me.z : eye.z - 0.6) > FRONT + 0.4)) trip = false;
    direct();
    const jump = first || calm, share = jump ? 1 : 1 - Math.exp(-dt * 3.4), turn = jump ? 1 : 1 - Math.exp(-dt * 4.4);
    first = false;
    eye.lerp(want, share);
    const rest = [shorter(wish.yaw - lens.yaw), wish.pitch - lens.pitch, wish.fov - lens.fov];
    lens.yaw += rest[0] * turn; lens.pitch += rest[1] * turn; lens.fov += rest[2] * share;
    // The front door opens for whoever comes near, and never shuts in the visitor's face. Open, it leans against the wall.
    const open = Number(Math.hypot(me.x, me.z - D / 2) < 2.7 || Math.hypot(eye.x, eye.z - D / 2) < 1.8);
    swing = calm ? open : swing + clamp(open - swing, -dt * 1.1, dt * 1.7);
    hinge.rotation.y = smooth(swing) * 2.9;
    // The back door always stands open. He pushes it out of the way when he runs past.
    const pushed = Number(trip && gate === GATES.back);
    push = calm ? pushed : push + clamp(pushed - push, -dt, dt * 1.8);
    leaf.rotation.y = -mix(1.95, 2.95, smooth(push));
    busy ||= swing !== open || push !== pushed || eye.distanceTo(want) > 0.004 || Math.abs(rest[0]) + Math.abs(rest[1]) > 0.001 || Math.abs(rest[2]) > 0.03;
    camera.position.copy(eye);
    camera.rotation.set(lens.pitch, lens.yaw, 0, 'YXZ');
    camera.fov = lens.fov;
    camera.updateProjectionMatrix();
    if (runner) {
      runner.pose(me.stride, me.effort);
      runner.group.position.set(me.x, me.y, me.z);
      runner.group.rotation.y = me.heading;
      runner.group.visible = Math.hypot(eye.x - me.x, eye.z - me.z) > 0.9;
    }
    mine.position.set(me.x, level(me) + (me.z > FRONT + 1.05 ? 0.13 : 0.014), me.z);
    const aim = where === 'inside' && chosen === null && !route.length && goal ? goal : hover;
    mark.visible = Boolean(aim);
    if (aim) { mark.position.set(aim[0], 0, aim[1]); mark.rotation.y = lens.yaw; }
    if (me.z > FRONT) tread.uProgress.value = path.reduce((best, p, i) => (Math.hypot(p[0] - me.x, p[1] - me.z) < Math.hypot(path[best][0] - me.x, path[best][1] - me.z) ? i : best), 0) / (path.length - 1);
    renderer.render(scene, camera);
    const next = closest(), here = indoors(eye) ? 'inside' : 'outside';
    if (next !== near) { near = next; onnear?.(near); }
    if (here !== place) { place = here; onplace?.(place); }
    last = busy ? now : 0;
    if (busy) invalidate();
  }
  function invalidate() { if (alive && seen && !waiting) waiting = requestAnimationFrame(frame); }

  function setTheme(name) {
    colours = THEMES[name] ?? THEMES.light;
    uniforms.uSun.value.set(colours.sun); uniforms.uShadow.value.set(colours.shadow); uniforms.uNight.value = colours.night;
    for (const redo of [...painters, ...ranges]) redo();
    invalidate();
  }
  function resize() {
    wide = canvas.clientWidth; tall = canvas.clientHeight;
    if (wide < 2) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (wide * tall))));
    renderer.setSize(wide, tall, false);
    camera.aspect = wide / tall;
    camera.updateProjectionMatrix();
    view = overview(plan, camera.aspect);
    invalidate();
  }

  // ---- clicks --------------------------------------------------------------------------------------
  const ray = new Raycaster(), spot = new Vector2();
  const whole = new Box3(new Vector3(-W / 2 - 0.5, -FOOT, -FRONT), new Vector3(W / 2 + 0.5, HEIGHT + RISE * 0.5, FRONT + 0.6));
  const room = new Box3(new Vector3(-W / 2, 0, -D / 2), new Vector3(W / 2, RIDGE, D / 2));
  // The doors from inside, and a hand's width around them. Only there to be hit.
  const exits = [[front.door, GATES.front, D / 2 - 0.02, Math.PI], [door, GATES.back, -D / 2 + 0.02, 0]].map(([{ x, w, h }, to, z, turn]) => {
    const mesh = add(new PlaneGeometry(w + 0.6, h + 0.3), glazing, x, (h + 0.3) / 2, z, turn);
    mesh.visible = false;
    mesh.userData.gate = to;
    return mesh;
  });
  /** The camera is still on its way through a door. */
  const passing = () => indoors(eye) !== (where === 'inside');
  /** What is under this point of the canvas: a door, a painting, the easel, or a place to walk to. For a wall that is the floor in front of it. */
  function pick(x, y) {
    if (trip || passing()) return null;
    spot.set((x / wide) * 2 - 1, 1 - (y / tall) * 2);
    ray.setFromCamera(spot, camera);
    if (where === 'outside') {
      if (newest && ray.intersectObject(latest).length) return { easel: true };
      return ray.ray.intersectBox(whole, v) ? { gate: GATES.front } : null;
    }
    const hit = ray.intersectObjects([...targets, ...exits])[0]?.object.userData;
    if (hit) return hit.gate ? hit : { painting: hit.i };
    ray.ray.intersectBox(room, v); // from inside: where the line of sight ends
    return v.y > RIDGE - 0.01 ? null : { floor: inside(v.x, v.z) };
  }
  function move(to, by = GATES.front) {
    if (where !== to) { gate = by; where = to; crumbs = []; route = through(to === 'inside'); }
    closer = false; hover = null;
    held.clear();
    invalidate();
  }
  function enter() {
    if (where === 'inside' || trip) return;
    chosen = null; look = tip = 0;
    // An upright screen shows less of the wall: turn a little, so that the open door is in the picture.
    yaw = camera.aspect < 1 ? -0.27 : 0;
    goal = [0.9, D * 0.03];
    move('inside');
  }
  function leave(by = GATES.front) {
    chosen = null; look = tip = 0;
    goal = path[start];
    move('outside', by);
    trip = !calm;
  }
  function go(i) {
    chosen = i; look = tip = 0;
    yaw = towards(i);
    goal = inside(...places[i].stand);
    move('inside');
  }
  /** Close to the painting he looks at, outside to the one on the easel. The second time back again. */
  function zoom() {
    const item = where === 'outside' ? newest : paintings[chosen];
    if (!item?.src) return;
    closer = !closer; look = tip = 0;
    if (closer) show(where === 'outside' ? latest : pictures[chosen], item.large);
    invalidate();
  }
  /** On from a painting: keep looking where the camera looks. */
  function release() {
    if (chosen !== null) { yaw = wish.yaw; tip = look = 0; }
    chosen = null; closer = false;
  }

  // Labels are painted in the font of the page.
  await Promise.all([
    document.fonts?.load('700 16px Hind').catch(() => {}), document.fonts?.load('400 16px Hind').catch(() => {}),
    contours && new Promise((done) => { const image = new Image(); image.onload = () => { map = image; done(); }; image.onerror = done; image.src = contours; }),
  ]);
  setTheme(theme);
  resize();

  return {
    enter, setTheme, resize,
    /** The first picture with everybody in it has been drawn. */
    ready: ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))),
    /** Escape: away from the painting, then out of the hut. */
    back() { if (closer) zoom(); else if (where === 'inside') leave(); },
    /** Enter: into the hut, or close to the painting in front of him. */
    act() {
      if (where === 'outside') return closer ? zoom() : enter();
      if (near === null) return;
      if (chosen !== near) go(near);
      zoom();
    },
    /** Arrow keys: up and down walk, left and right turn. */
    hold(way, on) {
      if (!on) held.delete(way);
      else if (where === 'outside' && way === 'up') enter();
      else { if (where === 'inside' && !route.length) { release(); goal = null; } held.add(way); }
      invalidate();
    },
    rest() { held.clear(); invalidate(); },
    tap(x, y) {
      const hit = pick(x, y);
      if (hit?.gate) return where === 'outside' ? enter() : leave(hit.gate);
      if (closer || hit?.easel) return zoom();
      if (!hit) return;
      if (hit.painting !== undefined) return hit.painting === chosen && !goal ? zoom() : go(hit.painting);
      release();
      goal = hit.floor;
      yaw = Math.atan2(eye.x - goal[0], eye.z - goal[1]);
      invalidate();
    },
    /** The mouse is here, or has left. Returns what a click would do: 'go', 'closer', 'away', 'walk' or nothing. */
    over(x, y) {
      const hit = x === undefined ? null : pick(x, y), before = hover;
      hover = closer ? null : hit?.floor ?? null;
      if (hover || before) invalidate();
      if (!hit) return closer ? 'away' : '';
      if (hit.gate) return 'go';
      if (closer) return 'away';
      if (hit.easel) return 'closer';
      if (hit.painting === undefined) return 'walk';
      return hit.painting !== chosen || goal ? 'go' : paintings[chosen].src ? 'closer' : '';
    },
    drag(dx, dy) {
      hover = null;
      if (where === 'outside' && !closer) { look = clamp(look + dx, ...ORBIT); tip = clamp(tip + dy, -0.08, 0.6); }
      else {
        // A little to the side he stays with the painting, further on it is about the room again.
        if (!closer && chosen !== null && !goal && Math.abs(look - dx) > 0.35) release();
        if (closer || (chosen !== null && !goal)) look -= dx; else yaw -= dx;
        tip = clamp(tip + dy, -0.6, 0.75);
      }
      invalidate();
    },
    visible(yes) { seen = yes; if (yes) invalidate(); else held.clear(); },
    destroy() { alive = false; renderer.dispose(); },
  };
}
