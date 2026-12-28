/**
 * The 3D landscape behind the homepage (three.js, loaded lazily).
 *
 * Painted like a Swiss relief map: light from the north-west, warm sunlit
 * faces, cool blue shadows, brown contour lines every 5 m and a heavier one
 * every 25 m, haze in the distance.
 *
 * What stands in it (runner, castle, camper, hut, cows ...) was modelled in
 * Blender, see scripts/blender/props.py. Only the gallery hut is built in hut.js,
 * and one can go in: the runner leaves the trail and the paintings page takes over.
 *
 * It only draws when something changes (scroll, resize, theme), so it costs
 * nothing while you read.
 */
import {
  BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, ConeGeometry,
  BackSide, CylinderGeometry, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, OctahedronGeometry,
  PerspectiveCamera, PlaneGeometry, QuadraticBezierCurve3, Raycaster, Scene, ShaderMaterial, SRGBColorSpace,
  TubeGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { SIZE, Z_NEAR, LAKE, buildGround, buildShade, buildTrail, heightAt, noise } from '../lib/terrain.js';
import { THICK, hang } from '../lib/gallery.js';
import { APPROACH, EASEL, WAIT, easelGeometry, hutGeometry, hutSign, overview } from './hut.js';
import { Runner, facing, loadProps, propMaterial, shadowPatch } from './props.js';

const LIGHT = new Vector3(-0.66, 0.5, -0.36).normalize();

const THEMES = {
  light: {
    haze: '#dfe9ee', sun: '#fff3d2', shadow: '#7f94bd', meadow: '#dfe6b4', forest: '#a9c68a',
    rock: '#d9d3c6', snow: '#ffffff', contour: '#9c6a3c', water: '#8fc3de', shore: '#4d94b8',
    tree: '#6f9a5c', done: '#d8232a', todo: '#ffffff', edge: '#3b3b36', contourStrength: 0.8, ambient: 0.5, night: 0,
  },
  dark: {
    haze: '#16303f', sun: '#b9d2de', shadow: '#0c1c2b', meadow: '#39584f', forest: '#24473f',
    rock: '#50636c', snow: '#c4d6df', contour: '#a9c6cf', water: '#1b4a63', shore: '#5d9dbb',
    tree: '#4a7f6c', done: '#ff5a52', todo: '#e9eef0', edge: '#08131b', contourStrength: 0.42, ambient: 0.42, night: 1,
  },
};

/**
 * Where everything stands. `at` is the share of the trail, `out` the distance to
 * its side (negative = left), `back` how much further away. `turn` in degrees.
 * `room` keeps the trees away, `clear` also in front of it, `high` stretches the shadow.
 */
const SCENERY = [
  { model: 'minster', at: 0.08, out: 6.8, back: 5, turn: -24, room: 6.5, clear: 11, high: 8 },
  { model: 'castle', at: 0.165, out: -11.5, back: 18.5, turn: 24, room: 7, clear: 12, high: 8 },
  { model: 'van', at: 0.36, out: 6.2, back: 7.5, turn: 8, room: 4.5, clear: 12, high: 2.4 },
  { model: 'hut', at: 0.6, out: -8.5, back: 14, turn: 30, room: 5.5, clear: 11, high: 4 },
  { model: 'gallery', at: 0.7, out: 6.5, back: 18, turn: -34, room: 8, clear: 13, high: 5, scale: 0.86 },
  { model: 'bench', at: 0.83, out: 9.5, back: -2.5, turn: 158, room: 3.4, clear: 10, high: 0.8, scale: 1.25 },
  { model: 'arch', at: 1, out: 0.3, back: 1.6, along: true, room: 5 },
  { model: 'cow', at: 0.1, out: -9, back: 1, turn: 30, room: 2.2, high: 1, scale: 1.25 },
  { model: 'cow', at: 0.12, out: -13.5, back: 3, turn: 205, room: 2.2, high: 1, scale: 1.2 },
  { model: 'cowGrey', at: 0.24, out: 9, back: 2, turn: 160, room: 2.2, high: 1, scale: 1.25 },
  { model: 'cowGrey', at: 0.25, out: 12.5, back: 6, turn: -20, room: 2.2, high: 1, scale: 1.2 },
  { model: 'cow', at: 0.45, out: 9.5, back: 1, turn: 15, room: 2.2, high: 1, scale: 1.25 },
  { model: 'cow', at: 0.46, out: 13, back: 5, turn: 190, room: 2.2, high: 1, scale: 1.25 },
  { model: 'cowGrey', at: 0.7, out: 17, back: 9, turn: 200, room: 2.2, high: 1, scale: 1.25 },
  { model: 'cow', at: 0.9, out: -9.5, back: 3, turn: 20, room: 2.2, high: 1, scale: 1.2 },
  { model: 'bale', at: 0.2, out: -8, back: 3, turn: 30, room: 1.4, high: 0.5, scale: 1.2 },
  { model: 'bale', at: 0.2, out: -10.2, back: 5.4, turn: -15, room: 1.4, high: 0.5, scale: 1.2 },
  { model: 'bale', at: 0.52, out: 7, back: 3, turn: 60, room: 1.4, high: 0.5, scale: 1.2 },
  { model: 'marmot', at: 0.54, out: 3.6, back: 2.5, turn: -20, room: 1.2, high: 0.6, scale: 1.5 },
  { model: 'marmot', at: 0.915, out: 3.4, back: 3, turn: -30, room: 1.2, high: 0.6, scale: 1.5 },
];
const BOATS = [[33, 7, 24, 1.2], [44, -6, 140, 1.15], [38, 24, -20, 1.1]]; // x, z, turn, scale

// uMap is 1 while the scene is seen from above as a map: no haze then.
const FOG = /* glsl */ `
  uniform vec3 uHaze; uniform float uMap;
  vec3 haze(vec3 c, float d) { return mix(c, uHaze, smoothstep(90.0, 330.0, d) * 0.96 * (1.0 - uMap)); }
`;

export function createLandscape(canvas, trace, stops, { theme = 'light', models } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;

  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, 1, 480);

  // Colours every material reads, so a theme change is one update.
  const uniforms = Object.fromEntries(
    ['haze', 'sun', 'shadow', 'meadow', 'forest', 'rock', 'snow', 'contour', 'water', 'shore', 'tree', 'done', 'todo', 'edge']
      .map((name) => ['u' + name[0].toUpperCase() + name.slice(1), { value: new Color() }])
  );
  uniforms.uContourStrength = { value: 0.5 };
  uniforms.uAmbient = { value: 0.5 };
  uniforms.uProgress = { value: 0 };
  uniforms.uSide = { value: 0 };
  uniforms.uMap = { value: 0 };
  uniforms.uNight = { value: 0 };
  uniforms.uLight = { value: LIGHT };

  // ---- ground ----------------------------------------------------------------
  const trail = buildTrail(trace);
  const nx = small ? 210 : 330, nz = small ? 270 : 430;
  const ground = buildGround(trail, nx, nz);
  const shade = buildShade(ground, LIGHT);

  const position = new Float32Array(nx * nz * 3);
  const extra = new Float32Array(nx * nz * 2); // shade, distance to trail
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const o = j * nx + i;
      position[o * 3] = (i / (nx - 1) - 0.5) * SIZE.x;
      position[o * 3 + 1] = ground.height[o];
      position[o * 3 + 2] = Z_NEAR - (j / (nz - 1)) * SIZE.z;
      extra[o * 2] = shade[o];
      extra[o * 2 + 1] = ground.distance[o];
    }
  }
  const index = new Uint32Array((nx - 1) * (nz - 1) * 6);
  // Far rows last would overdraw; near rows first lets the depth test skip work.
  let q = 0;
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      index[q++] = a; index[q++] = b; index[q++] = c;
      index[q++] = b; index[q++] = d; index[q++] = c;
    }
  }
  const groundGeometry = new BufferGeometry();
  groundGeometry.setAttribute('position', new BufferAttribute(position, 3));
  groundGeometry.setAttribute('extra', new BufferAttribute(extra, 2));
  groundGeometry.setIndex(new BufferAttribute(index, 1));
  groundGeometry.computeVertexNormals();

  const groundMaterial = new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec2 extra;
      varying vec3 vPos; varying vec3 vNormal2; varying vec2 vExtra; varying float vDepth;
      void main() {
        vPos = position; vNormal2 = normal; vExtra = extra;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      ${FOG}
      uniform vec3 uSun, uShadow, uMeadow, uForest, uRock, uSnow, uContour, uShore, uLight;
      uniform float uContourStrength, uAmbient;
      varying vec3 vPos; varying vec3 vNormal2; varying vec2 vExtra; varying float vDepth;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
      }
      float line(float v, float width) {
        float w = fwidth(v);
        float d = abs(fract(v - 0.5) - 0.5) / max(w, 1e-4);
        return (1.0 - smoothstep(width - 0.5, width + 0.6, d)) * (1.0 - smoothstep(0.22, 0.6, w));
      }
      void main() {
        vec3 n = normalize(vNormal2);
        float y = vPos.y;
        float patches = n2(vPos.xz * 0.075) * 0.65 + n2(vPos.xz * 0.21) * 0.35;
        float forest = smoothstep(0.5, 0.54, patches) * smoothstep(3.0, 6.5, vExtra.y) * (1.0 - smoothstep(22.0, 30.0, y));
        float rock = max(smoothstep(22.0, 34.0, y + patches * 10.0), smoothstep(0.74, 0.56, n.y) * smoothstep(8.0, 16.0, y));
        float snow = smoothstep(31.0, 43.0, y + patches * 12.0) * smoothstep(0.42, 0.62, n.y);
        vec3 c = mix(uMeadow, uForest, forest * 0.85);
        c = mix(c, uRock, rock);
        c = mix(c, uSnow, snow);

        float sun = clamp(dot(n, uLight), 0.0, 1.0) * mix(0.25, 1.0, vExtra.x);
        float lit = smoothstep(0.05, 0.78, sun);
        c *= mix(uShadow * 1.05, uSun * 1.04, clamp(lit + uAmbient * (0.25 + 0.4 * n.y), 0.0, 1.0));

        float metres = y / 0.17;
        float minor = line(metres / 5.0, 0.5) * 0.62;
        float major = line(metres / 25.0, 1.0);
        vec3 ink = mix(uContour, uShore, snow);
        c = mix(c, ink, max(minor, major) * uContourStrength * (1.0 - 0.75 * smoothstep(70.0, 210.0, vDepth) * (1.0 - uMap)));
        // Shoreline
        c = mix(c, uShore, (1.0 - smoothstep(0.0, 0.32, abs(y - ${LAKE.toFixed(1)}))) * 0.7);
        gl_FragColor = vec4(haze(c, vDepth), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  scene.add(new Mesh(groundGeometry, groundMaterial));

  // ---- lake ------------------------------------------------------------------
  const lake = new Mesh(new PlaneGeometry(150, 130), new ShaderMaterial({
    uniforms,
    vertexShader: `varying vec3 vPos; varying float vDepth;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; vec4 mv = viewMatrix * w; vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${FOG} uniform vec3 uWater, uShore, uSun; varying vec3 vPos; varying float vDepth;
      void main() { vec3 c = mix(uWater, uWater * uSun * 1.12, smoothstep(-40.0, 50.0, -vPos.z + vPos.x * 0.4)); gl_FragColor = vec4(haze(c, vDepth), 1.0);
      #include <colorspace_fragment>
      }`,
  }));
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(46, LAKE, 14);
  scene.add(lake);

  // ---- places for the models --------------------------------------------------
  const trailAt = (at) => trail[Math.round(at * (trail.length - 1))];
  const places = SCENERY.map((item) => {
    const p = trailAt(item.at);
    const x = p.x + item.out, z = p.z - item.back;
    let turn = ((item.turn ?? 0) * Math.PI) / 180;
    if (item.along) turn = facing(trailAt(Math.min(1, item.at + 0.012)), trailAt(item.at - 0.012));
    return { ...item, x, z, turn };
  });

  // ---- trees -----------------------------------------------------------------
  const treeGeometry = new ConeGeometry(0.62, 2.3, 6);
  treeGeometry.translate(0, 1.0, 0);
  const treeMaterial = new ShaderMaterial({
    uniforms,
    vertexShader: `varying vec3 vN; varying float vDepth; varying float vH;
      void main() { vN = normalize(mat3(instanceMatrix) * normal); vH = position.y; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${FOG} uniform vec3 uTree, uSun, uShadow, uLight; varying vec3 vN; varying float vDepth; varying float vH;
      void main() { float s = clamp(dot(normalize(vN), uLight) * 0.75 + 0.42, 0.0, 1.0) * (0.72 + vH * 0.14);
        gl_FragColor = vec4(haze(uTree * mix(uShadow, uSun * 1.12, s), vDepth), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const spots = [];
  const wanted = small ? 1100 : 2600;
  let seed = 7;
  const random = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  for (let tries = 0; tries < 60000 && spots.length < wanted; tries++) {
    const x = (random() - 0.5) * 190, z = Z_NEAR - 4 - random() * 250;
    if (noise(x * 0.075 + 31, z * 0.075 + 17) < 0.56) continue;
    const y = heightAt(ground, x, z);
    if (y < LAKE + 0.8 || y > 25) continue;
    const toTrail = (dz) => {
      const i = Math.round((x / SIZE.x + 0.5) * (nx - 1)), j = Math.round(((Z_NEAR - z + dz) / SIZE.z) * (nz - 1));
      return ground.distance[j * nx + i] ?? 99;
    };
    // Not on the trail, and not where it would hide the runner behind it.
    if (toTrail(0) < 3.2 || toTrail(2.6) < 1.7 || toTrail(5.2) < 1.7) continue;
    if (places.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < p.room ** 2 || (p.clear && z > p.z && z < p.z + p.clear && Math.abs(x - p.x) < p.room * 0.85))) continue;
    spots.push([x, y, z, 0.7 + random() * 0.75]);
  }
  const trees = new InstancedMesh(treeGeometry, treeMaterial, spots.length);
  const dummy = new Object3D();
  spots.forEach(([x, y, z, s], i) => {
    dummy.position.set(x, y - 0.1, z);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trees.setMatrixAt(i, dummy.matrix);
  });
  scene.add(trees);

  // ---- the trail -------------------------------------------------------------
  const points = trail.map((p) => new Vector3(p.x, heightAt(ground, p.x, p.z) + 0.16, p.z));
  const curve = new CatmullRomCurve3(points);
  const tube = (radius, fragment, offset, line = curve, pieces = 900) => {
    const mesh = new Mesh(new TubeGeometry(line, pieces, radius, 6), new ShaderMaterial({
      uniforms,
      vertexShader: `varying vec2 vUv; varying float vDepth;
        void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, ${offset}, 0.0), 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `${FOG} uniform vec3 uDone, uTodo, uEdge; uniform float uProgress, uSide; varying vec2 vUv; varying float vDepth;
        void main() { ${fragment} gl_FragColor = vec4(haze(c, vDepth), 1.0);
        #include <colorspace_fragment>
        }`,
    }));
    scene.add(mesh);
  };
  tube(0.4, 'vec3 c = uEdge;', '-0.02');
  tube(0.33, 'vec3 c = vUv.x < uProgress ? uDone : uTodo;', '0.1');

  // A side path to the door of the gallery hut. It ends like the trail on the paintings page.
  const hut = places.find((p) => p.model === 'gallery'), plan = hang([]), wall = plan.depth / 2 + THICK;
  const along = Math.sin(hut.turn), across = Math.cos(hut.turn);
  /** From the hut's own metres into the landscape; without a height onto the ground. */
  const yard = (x, z, y) => {
    const p = new Vector3(hut.x + (x * across + z * along) * hut.scale, 0, hut.z + (z * across - x * along) * hut.scale);
    p.y = y === undefined ? heightAt(ground, p.x, p.z) + 0.1 : heightAt(ground, hut.x, hut.z) - 0.1 + y * hut.scale;
    return p;
  };
  const fork = curve.getPointAt(hut.at), approach = APPROACH.map(([x, z]) => yard(x, wall + z));
  const sidePath = new CatmullRomCurve3([fork, ...[0.66, 0.33].map((t) => { const p = approach[0].clone().lerp(fork, t); p.y = heightAt(ground, p.x, p.z) + 0.1; return p; }), ...approach]);
  tube(0.3, 'vec3 c = uEdge;', '-0.04', sidePath, 60);
  tube(0.23, 'vec3 c = vUv.x < uSide ? uDone : uTodo;', '0.06', sidePath, 60);
  const footsteps = sidePath.getSpacedPoints(200);

  // ---- signposts -------------------------------------------------------------
  const pole = new MeshBasicMaterial({ color: '#6d7679' });
  function drawSign(text, flip) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.beginPath();
    if (flip) { g.moveTo(512, 0); g.lineTo(58, 0); g.lineTo(0, 64); g.lineTo(58, 128); g.lineTo(512, 128); }
    else { g.moveTo(0, 0); g.lineTo(454, 0); g.lineTo(512, 64); g.lineTo(454, 128); g.lineTo(0, 128); }
    g.closePath();
    g.fillStyle = '#ffc800'; g.fill();
    g.fillStyle = '#000'; g.textBaseline = 'middle'; g.textAlign = 'center';
    let size = 74;
    do g.font = `700 ${size}px Hind, sans-serif`; while (g.measureText(text).width > 400 && (size -= 4) > 30);
    g.fillText(text, flip ? 284 : 228, 71);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  const signs = [];
  for (const stop of stops) {
    const p = curve.getPointAt(Math.min(1, Math.max(0, stop.at)));
    // The post stands opposite the text panel, unless the trail runs behind it there.
    const crossings = (s) => points.filter((t) => t.z < p.z - 1 && t.z > p.z - 18 && (t.x - p.x) * s > 1.2 && (t.x - p.x) * s < 8).length;
    const opposite = stop.side === 'left' ? 1 : -1;
    const side = stop.post ? (stop.post === 'left' ? -1 : 1) : crossings(opposite) > crossings(-opposite) + 4 ? -opposite : opposite;
    const group = new Group();
    // Far enough out that neither post nor board covers the trail.
    let out = 2.2;
    const clear = (o) => points.every((t) => Math.abs(t.z - p.z) > 9 || Math.min(...[0, 1.5, 3, 4.4].map((b) => Math.hypot(t.x - (p.x + side * (o + b)), t.z - (p.z - 0.6)))) > 2);
    while (out < 9 && !clear(out)) out += 0.4;
    const gx = p.x + side * out;
    group.position.set(gx, heightAt(ground, gx, p.z), p.z - 0.6);
    const post = new Mesh(new CylinderGeometry(0.09, 0.09, 5, 8), pole);
    post.position.y = 2.5;
    // Away from the trail, but the one for the gallery points to its hut.
    const tip = stop.door ? Math.sign(hut.x - gx) : side;
    const texture = drawSign(stop.label, tip < 0);
    const board = new Mesh(new PlaneGeometry(4.4, 1.1), new MeshBasicMaterial({ map: texture, transparent: true, side: DoubleSide }));
    board.position.set(side * (tip === side ? 2.05 : 1.3), 4.2, 0.12);
    group.add(post, board);
    scene.add(group);
    signs.push({ stop, texture, board, tip });
  }

  // You are here: the yellow diamond that marks every Swiss hiking trail.
  const here = new Group();
  const diamond = (r, color, side) => {
    const mesh = new Mesh(new OctahedronGeometry(r), new MeshBasicMaterial({ color, ...(side && { side }) }));
    mesh.scale.set(1.5, 1, 0.5);
    return mesh;
  };
  here.add(diamond(1.22, '#000000', BackSide), diamond(1.0, '#ffc800'));
  scene.add(here);

  // ---- models from Blender ----------------------------------------------------
  const height = (x, z) => heightAt(ground, x, z);
  let runner = null, cabin = null, cable = null, balloon = null, house = null;

  function addShadows(list) {
    const position = [], dark = [], index = [];
    for (const item of list) {
      const patch = shadowPatch({ ...item, light: LIGHT, ground: height });
      const base = position.length / 3;
      position.push(...patch.position);
      dark.push(...patch.dark);
      index.push(...patch.index.map((i) => i + base));
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute('dark', new BufferAttribute(new Float32Array(dark), 1));
    geometry.setIndex(index);
    const mesh = new Mesh(geometry, new ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: `attribute float dark; varying float vDark; varying float vDepth;
        void main() { vDark = dark; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uShadow; uniform float uMap; varying float vDark; varying float vDepth;
        void main() { gl_FragColor = vec4(uShadow * 0.28, vDark * (1.0 - smoothstep(90.0, 260.0, vDepth)));
        #include <colorspace_fragment>
        }`,
    }));
    scene.add(mesh);
    return mesh;
  }

  /** The hut of the paintings page, and the easel by its door. */
  function gallery(material) {
    const group = new Group(), easel = new Mesh(easelGeometry(), material);
    house = new Mesh(hutGeometry(plan, { foot: 3, closed: true }), material);
    easel.position.set(EASEL.x, 0, wall + EASEL.z);
    easel.rotation.y = EASEL.turn;
    group.add(house, hutSign(plan, () => invalidate()), easel);
    return group;
  }

  async function addModels(url) {
    const material = propMaterial(uniforms, FOG);
    const props = await loadProps(url, material);
    if (!alive) return;
    for (const p of places) {
      const model = p.model === 'gallery' ? gallery(material) : props.copy(p.model);
      const size = p.scale ?? 1;
      model.position.set(p.x, height(p.x, p.z) - (p.high > 2 ? 0.1 : 0.02), p.z);
      model.rotation.y = p.turn;
      model.scale.setScalar(size);
      scene.add(model);
    }
    const blots = places.filter((p) => p.high).map((p) => ({ x: p.x, z: p.z, radius: p.room * 0.62, height: p.high }));
    const legs = places.filter((p) => p.along).flatMap((p) => [-3, 3].map((o) => ({ x: p.x + Math.cos(p.turn) * o, z: p.z - Math.sin(p.turn) * o, radius: 0.8, height: 2.5 })));
    addShadows([...blots, ...legs]);

    for (const [x, z, turn, size] of BOATS) {
      const boat = props.copy('boat');
      boat.position.set(x, LAKE + 0.05, z);
      boat.rotation.y = (turn * Math.PI) / 180;
      boat.scale.setScalar(size);
      scene.add(boat);
    }

    // A cable car crosses the valley; the cabin moves as you walk.
    const ends = [[-46, -52], [54, -96]].map(([x, z]) => {
      const pylon = props.copy('pylon');
      pylon.position.set(x, height(x, z), z);
      pylon.scale.setScalar(1.25);
      return pylon;
    });
    const turn = facing(ends[0].position, ends[1].position);
    const tops = ends.map((e) => { e.rotation.y = turn; scene.add(e); return e.position.clone().add(new Vector3(0, 10.1, 0)); });
    const sag = tops[0].clone().add(tops[1]).multiplyScalar(0.5).add(new Vector3(0, -7, 0));
    // The wires dissolve where the camera passes close by.
    const wire = new ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: 'varying float vDepth; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `${FOG} varying float vDepth;
        void main() { gl_FragColor = vec4(haze(vec3(0.07, 0.085, 0.095), vDepth), smoothstep(16.0, 34.0, vDepth));
        #include <colorspace_fragment>
        }`,
    });
    for (const o of [-1.7, 1.7]) {
      const shift = new Vector3(Math.cos(turn) * o, 0, -Math.sin(turn) * o);
      const line = new QuadraticBezierCurve3(tops[0].clone().add(shift), sag.clone().add(shift), tops[1].clone().add(shift));
      scene.add(new Mesh(new TubeGeometry(line, 40, 0.05, 4), wire));
      if (o < 0) cable = line;
    }
    cabin = props.copy('gondola');
    cabin.rotation.y = turn + Math.PI / 2;
    cabin.scale.setScalar(1.7);
    scene.add(cabin);

    balloon = props.copy('balloon');
    balloon.scale.setScalar(1.5);
    scene.add(balloon);

    runner = new Runner(props.copy('runner'));
    runner.group.scale.setScalar(1.6);
    scene.add(runner.group);
    lastDraw = 0;
    invalidate();
  }

  // ---- camera ----------------------------------------------------------------
  // The camera glides over a heavily smoothed version of the trail.
  const path = points.map((_, i) => {
    const sum = new Vector3();
    let weight = 0;
    for (let k = -60; k <= 60; k += 4) {
      const p = points[Math.min(points.length - 1, Math.max(0, i + k))];
      const w = Math.exp(-(k * k) / 1400);
      sum.addScaledVector(p, w);
      weight += w;
    }
    return sum.divideScalar(weight);
  });
  const smooth = new CatmullRomCurve3(path);
  const eye = new Vector3(), look = new Vector3(), spot = new Vector3();
  const above = new Vector3(), below = new Vector3(), aim = new Vector3();
  const ahead = new Vector3(), behind = new Vector3();
  let progress = 0, shift = 0, map = 0, width = 1, heightPx = 1, portrait = false, alive = true;
  let waiting = 0, driven = false; // the animation frame that is due, and whether the opening draws by itself
  let lastDraw = 0, lastAt = 0, stride = 0, effort = 0, forward = true, heading = null;
  let visit = 0, off = null, arrival = null; // 0..1 on the way to the hut, that way, and the picture at its end

  /** Moves the runner on; returns true while he still needs another frame. */
  function run(p, done, line = curve) {
    const now = performance.now();
    const dt = lastDraw ? Math.min(0.05, (now - lastDraw) / 1000) : 0;
    lastDraw = now;
    const step = (p - lastAt) * line.getLength(); // in units of the landscape
    lastAt = p;
    const moving = Math.abs(step) > 0.002;
    if (moving) forward = step > 0;
    // Longer way, more strides, but never faster than legs can go.
    stride += Math.min(Math.abs(step) / 3.4, dt * 2.7);
    effort += ((moving ? 1 : 0) - effort) * (1 - Math.exp(-dt * (moving ? 14 : 7)));
    if (!moving && effort < 0.02) effort = 0;
    runner.pose(stride, effort, done);
    // Look along the trail; scrolling up makes him turn around.
    const reach = 1.5 / line.getLength();
    line.getPointAt(Math.min(1, p + reach), ahead);
    line.getPointAt(Math.max(0, p - reach), behind);
    const target = facing(behind, ahead) + (forward ? 0 : Math.PI);
    heading ??= target;
    const turn = Math.atan2(Math.sin(target - heading), Math.cos(target - heading));
    heading += Math.abs(turn) < 0.01 ? turn : turn * (dt ? 1 - Math.exp(-dt * 9) : 1);
    runner.group.position.set(spot.x, spot.y + 0.32, spot.z);
    runner.group.rotation.y = heading;
    return moving || effort > 0 || Math.abs(turn) > 0.01;
  }

  /** Sets `spot` (the runner), `eye` and `aim` for the share `p` of the trail. */
  function place(p) {
    curve.getPointAt(p, spot);
    smooth.getPoint(p, look);
    // Start high above the valley, then come down to the trail.
    const intro = 1 - Math.min(1, p / 0.12);
    const ease = intro * intro * (3 - 2 * intro);
    // At the end it steps back, so the finish gate fits in.
    const outro = Math.min(1, Math.max(0, (p - 0.9) / 0.1)), last = outro * outro * (3 - 2 * outro);
    const far = (portrait ? 42 : 34) + ease * 10 + last * 3;
    const up = 11 + ease * 7 - last * 2.5;
    const x = look.x * 0.55 + spot.x * 0.45;
    const y = look.y * 0.5 + spot.y * 0.5;
    eye.set(x * 0.9 + 3, y + up, spot.z + far);
    const floor = heightAt(ground, eye.x, eye.z) + 6;
    if (eye.y < floor) eye.y = floor;
    aim.set(x, y + 5.5 + ease * 3 - last * 1.5, spot.z - 26 - ease * 8 + last * 14);
    return { x, last };
  }

  // Where a ridge would hide the runner, the camera climbs until it sees his feet.
  const STEPS = 160;
  let climb = null;
  function planClimb() {
    const raw = new Float32Array(STEPS + 1);
    for (let k = 0; k <= STEPS; k++) {
      place(k / STEPS);
      const feet = spot.y + 0.7;
      for (let t = 0.05; t < 0.72; t += 0.025) {
        const x = spot.x + (eye.x - spot.x) * t, z = spot.z + (eye.z - spot.z) * t;
        // Height the line of sight needs here, extended to the camera.
        const needed = feet + (heightAt(ground, x, z) + 0.75 - feet) / t;
        raw[k] = Math.max(raw[k], needed - eye.y);
      }
      raw[k] = Math.min(raw[k], 16);
    }
    // Widen the peaks, then round them off, so the camera glides instead of jumping.
    const wide = raw.map((_, k) => Math.max(...raw.subarray(Math.max(0, k - 4), k + 5)));
    climb = wide.map((_, k) => {
      let sum = 0, weight = 0;
      for (let o = -6; o <= 6; o++) {
        const w = Math.exp(-(o * o) / 12);
        sum += wide[Math.min(STEPS, Math.max(0, k + o))] * w;
        weight += w;
      }
      return sum / weight;
    });
  }

  function draw() {
    if (!alive) return;
    const p = Math.min(1, Math.max(0, progress));
    const { x, last } = place(p);
    const k = Math.min(STEPS - 1, Math.floor(p * STEPS));
    const rise = climb[k] + (climb[k + 1] - climb[k]) * (p * STEPS - k);
    eye.y += rise;
    aim.y -= rise * 0.25;
    if (map > 0) {
      // Straight down, north at the top: the landscape as a map.
      below.set(x + 4, 0, spot.z - (portrait ? 62 : 58));
      above.set(below.x, portrait ? 205 : 190, below.z + 1.5);
      eye.lerp(above, map);
      aim.lerp(below, map);
    }
    // Off the trail to the hut: the picture ends as the paintings page begins.
    const t = visit * visit * (3 - 2 * visit);
    if (visit > 0) {
      eye.lerp(arrival.eye, t);
      aim.lerp(arrival.aim, t);
      off.getPointAt(t, spot);
    }
    camera.fov = portrait ? 46 : 38;
    if (visit > 0) camera.fov += (arrival.fov - camera.fov) * t;
    uniforms.uMap.value = map;
    camera.position.copy(eye);
    camera.lookAt(aim);
    // Slide the picture so the trail stays clear of the text panel.
    const dx = portrait ? 0 : shift * width * 0.19 * (1 - t);
    const dy = (portrait ? heightPx * (0.2 + 0.17 * last) * (1 - t) : 0) - (visit > 0 ? (arrival.top / 2) * t : 0); // on phones the finish gate stands above the panel
    camera.setViewOffset(width, heightPx, dx, dy, width, heightPx);
    // The marker floats over the runner; from above it is all you see of him.
    const size = (runner ? 0.42 + 0.85 * map : 1) * (1 - t) + 0.001;
    here.scale.setScalar(size);
    const done = Math.min(1, Math.max(0, (p - 0.985) / 0.013)); // over the finish line
    here.position.set(spot.x, spot.y + (runner ? 4.05 + 3 * map + 2.3 * done : 1.35), spot.z);
    const busy = runner ? (visit > 0 ? run(t, 0, off) : run(p, done)) : false;
    runner?.group.scale.setScalar(1.6 + (hut.scale - 1.6) * t); // larger than life on the trail, but not at the hut
    // To and fro over the valley, and parked before the camera gets there.
    if (cabin) cable.getPointAt(p < 0.63 ? 0.5 + 0.44 * Math.sin((p / 0.36) * 2 * Math.PI) : 0.06, cabin.position);
    if (balloon) balloon.position.set(34 - p * 32, 27 - p * 12 - last * 9 + Math.sin(p * 9) * 1.4, -84 - p * 100);
    uniforms.uProgress.value = p;
    uniforms.uSide.value = visit > 0 ? footsteps.reduce((best, f, i) => (f.distanceTo(spot) < footsteps[best].distanceTo(spot) ? i : best), 0) / 200 : 0;
    renderer.render(scene, camera);
    if (busy) invalidate();
  }
  const invalidate = () => { if (alive) waiting ||= requestAnimationFrame(() => { waiting = 0; if (!driven) draw(); }); };

  // A pixel budget keeps large and high-density screens smooth.
  let budget = small ? 1.6e6 : 4.2e6;
  function resize() {
    width = canvas.clientWidth || 1;
    heightPx = canvas.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(budget / (width * heightPx))));
    camera.aspect = width / heightPx;
    const upright = width / heightPx < 0.8;
    if (!climb || upright !== portrait) { portrait = upright; planClimb(); }
    renderer.setSize(width, heightPx, false);
    invalidate();
  }

  function setTheme(name) {
    const colours = THEMES[name] ?? THEMES.light;
    for (const [key, value] of Object.entries(colours)) {
      const u = uniforms['u' + key[0].toUpperCase() + key.slice(1)];
      if (typeof value === 'number') u.value = value;
      else u.value.set(value);
    }
    renderer.setClearColor(colours.haze, 0); // the sky is the CSS gradient behind the canvas
    invalidate();
  }

  /** The stop whose signpost is at this spot of the canvas (CSS pixels), or null. */
  const ray = new Raycaster();
  const pointer = new Vector2();
  function pick(x, y) {
    pointer.set((x / width) * 2 - 1, 1 - (y / heightPx) * 2);
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects([...signs.map((s) => s.board), ...(house ? [house] : [])])[0];
    if (hit?.object === house) { const stop = stops.find((s) => s.door); return stop ? { ...stop, href: stop.door } : null; }
    return hit ? signs.find((s) => s.board === hit.object).stop : null;
  }

  setTheme(theme);
  resize();
  // The landscape works without them, so a failed download only leaves it empty.
  const ready = models ? addModels(models).catch((error) => console.warn('Models not available.', error)) : Promise.resolve();
  // Signs are drawn on a canvas, so redraw them once the webfont is there.
  document.fonts?.load('700 74px Hind').then(() => {
    for (const s of signs) {
      s.board.material.map = drawSign(s.stop.label, s.tip < 0);
      s.texture.dispose();
    }
    invalidate();
  }).catch(() => {});

  return {
    trail,
    ready,
    resize,
    setTheme,
    pick,
    /** p: 0..1 along the trail. side: -1 panel left, 1 panel right, 0 centred. */
    set(p, side) { progress = p; shift = side; invalidate(); },
    drawNow: draw,
    /** Opens as a map from above, then tilts into the landscape. */
    unfold({ hold = 550, ms = 2300 } = {}) {
      let start = 0, frames = 0;
      map = 1;
      driven = true;
      const step = (now) => {
        if (!alive) return;
        start ||= now;
        // The first second shows how fast this graphics card is. Too slow: draw fewer pixels.
        if (++frames === 24 && (now - start) / 23 > 30) { budget *= 0.45; resize(); }
        const t = Math.min(1, Math.max(0, (now - start - hold) / ms));
        map = 1 - (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
        draw();
        if (t < 1) requestAnimationFrame(step);
        else { driven = false; invalidate(); }
      };
      draw();
      requestAnimationFrame(step);
    },
    /** He leaves the trail and runs to the hut. Ends with the first picture of the paintings page, below a navigation `top` pixels high. */
    enter(top, ms = 1300) {
      let start = 0;
      const view = overview(plan, width / (heightPx - top)), { x, y, z } = view.at();
      arrival = { eye: yard(x, z, y), aim: yard(0, 0, view.middle.y), fov: (Math.atan((Math.tan((view.fov * Math.PI) / 360) * heightPx) / (heightPx - top)) * 360) / Math.PI, top };
      // As far as the place where he waits there.
      const last = footsteps.findLastIndex((p) => (p.x - hut.x) * along + (p.z - hut.z) * across > (wall + WAIT) * hut.scale);
      off = new CatmullRomCurve3([spot.clone(), ...[0.4, 0.55, 0.7, 0.85, 1].map((t) => footsteps[Math.round(last * t)])]);
      lastAt = 0; forward = true;
      driven = true;
      return new Promise((done) => {
        const step = (now) => {
          if (!alive) return;
          start ||= now;
          visit = Math.min(1, Math.max(0.0001, (now - start) / ms));
          draw();
          if (visit < 1) requestAnimationFrame(step);
          else done();
        };
        requestAnimationFrame(step);
      });
    },
    /** Back on the trail, when the browser returns to this page. */
    comeBack() { visit = 0; lastAt = progress; heading = null; driven = false; invalidate(); },
    destroy() { alive = false; renderer.dispose(); },
  };
}
