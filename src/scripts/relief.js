/**
 * A block of real terrain you can turn (three.js, loaded lazily).
 *
 * It starts as a flat map seen from above, exactly on top of the drawing in the
 * page, then the land rises and the camera tilts. Country pages cut the block
 * along the border; the Lake Thun model is a plain rectangle.
 *
 * Painted by the rules of Swiss relief maps: light from one side, warm slopes
 * towards it, blue shadows, brown contour lines. The cut faces are signpost
 * yellow and show the same contour lines from the side.
 *
 * It only draws when something changes.
 */
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DataTexture, DoubleSide, ExtrudeGeometry, LinearFilter, Mesh,
  PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Shape, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { ringsOf } from '../lib/inset.js';
import { decodeRelief, refine } from '../lib/relief-data.js';

const THEMES = {
  light: {
    sun: '#fff4d6', shadow: '#7d90bb', contour: '#8f5f33', ink: 0.5, water: '#93c6e0', shore: '#3f86ab',
    wall: '#ffc800', wallShade: '#a87600', wallInk: '#5a3c00', ground: '#3b5245', groundStrength: 0.42, haze: '#dfe9ee', night: 0,
    ramp: [[-450, '#a4c294'], [0, '#b6d6a3'], [150, '#c9e0ab'], [400, '#e0e8b6'], [800, '#efe6b8'], [1300, '#efdab0'], [2000, '#e6d6c0'], [2800, '#ebe6e1'], [3500, '#f7f7f6'], [6000, '#ffffff']],
    alpine: [[-450, '#bfdca4'], [560, '#bfdca4'], [720, '#cbe3ab'], [1000, '#b3d194'], [1450, '#c5dba0'], [1850, '#e6e5bb'], [2200, '#e2d8c4'], [2650, '#ece8e4'], [3000, '#fbfbfb'], [6000, '#ffffff']],
  },
  dark: {
    sun: '#d6e8ee', shadow: '#0b1b29', contour: '#b9d3db', ink: 0.34, water: '#22597a', shore: '#6fb1d1',
    wall: '#ffc800', wallShade: '#8a6200', wallInk: '#3a2800', ground: '#040a10', groundStrength: 0.6, haze: '#16303f', night: 1,
    ramp: [[-450, '#2c5347'], [0, '#315b4d'], [150, '#3a6654'], [400, '#48735c'], [800, '#5d7f66'], [1300, '#708471'], [2000, '#76868b'], [2800, '#90a3ac'], [3500, '#c4d6dd'], [6000, '#e4eff3']],
    alpine: [[-450, '#315b4d'], [560, '#315b4d'], [720, '#3b6852'], [1000, '#2c5647'], [1450, '#416d59'], [1850, '#6a8574'], [2200, '#75858a'], [2650, '#93a6af'], [3000, '#c9dae0'], [6000, '#e8f2f5']],
  },
};
const LOW = -450, HIGH = 6000;
/** The canvas is this much larger than its box on every side, so the shadow never ends at an edge (see Relief.astro). */
const BLEED = 0.07;
const rad = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

const area = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * y; }, 0)) / 2;

/** Convex hull (monotone chain): the only points of a flat shape that can touch the edge of the picture. */
function corners(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length > 1 && (out.at(-1)[0] - out.at(-2)[0]) * (p[1] - out.at(-2)[1]) <= (out.at(-1)[1] - out.at(-2)[1]) * (p[0] - out.at(-2)[0])) out.pop();
      out.push(p);
    }
    return out;
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** Box blur with running sums, used to tell valleys from ridges. */
function blur(from, nx, ny, r) {
  const pass = (src, count, length, step, stride) => {
    const out = new Float32Array(src.length);
    for (let line = 0; line < count; line++) {
      const base = line * stride;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += src[base + clamp(k, 0, length - 1) * step];
      for (let k = 0; k < length; k++) {
        out[base + k * step] = sum / (2 * r + 1);
        sum += src[base + Math.min(length - 1, k + r + 1) * step] - src[base + Math.max(0, k - r) * step];
      }
    }
    return out;
  };
  return pass(pass(from, ny, nx, 1, nx), nx, ny, nx, 1);
}

/** How much sun each point of the coarse grid gets: 0 in a cast shadow, darker in valleys. */
function daylight({ nx, ny, height }, rise, sun) {
  const flat = Math.hypot(sun.x, sun.z), dx = sun.x / flat, dz = sun.z / flat, slope = sun.y / flat;
  const near = blur(height, nx, ny, 2), wide = blur(height, nx, ny, 8);
  const out = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const o = j * nx + i, h = height[o] * rise;
      let most = -1;
      for (let way = 1.2; way < 46; way = way * 1.13 + 0.35) {
        const x = i + dx * way, y = j + dz * way;
        if (x < 0 || y < 0 || x >= nx - 1 || y >= ny - 1) break;
        const a = x | 0, b = y | 0, u = x - a, v = y - b, q = b * nx + a;
        const there = (height[q] * (1 - u) + height[q + 1] * u) * (1 - v) + (height[q + nx] * (1 - u) + height[q + nx + 1] * u) * v;
        most = Math.max(most, (there * rise - h - slope * way) / (0.35 + way * 0.14));
      }
      const open = clamp(1 - ((near[o] - height[o]) * 0.35 + (wide[o] - height[o]) * 0.16) * rise, 0.55, 1.18);
      out[o] = (1 - 0.72 * clamp(most)) * open;
    }
  }
  return out;
}

export async function createRelief(canvas, {
  url, grid, outline = null, inset = null, box, light = [-0.85, 0.62, 0.12], view = {}, theme = 'light', labels = [], hazy = 0, alpine = false, thick = 0.028, keep = [], dress,
}) {
  const bytes = await new Response((await fetch(url)).body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  const coarse = decodeRelief(new Uint8Array(bytes), grid);
  const fine = refine(coarse);

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 10, 6000);

  // Drawing units: the 560 x 560 square of the flat outline. The block is centred on its box.
  const [bx, by, bw, bh] = box, cx = bx + bw / 2, cy = by + bh / 2;
  const gx = grid.x ?? 0, gy = grid.y ?? 0, cell = grid.cell ?? bw / (grid.nx - 1), step = cell / 2;
  // Grid points sit in the middle of their cell, except in the plain block, which starts at 0.
  const shift = grid.x === undefined ? 0 : cell / 2;
  const lift = (cell / grid.km / 1000) * grid.times; // units per metre
  const { nx, ny, height, water } = fine;
  const heightAt = (x, y) => {
    const u = clamp((x - gx - shift) / step, 0, nx - 1.001), v = clamp((y - gy - shift) / step, 0, ny - 1.001);
    const i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * nx + i;
    // The same two triangles per cell as the surface, so the cut faces meet it.
    return a + b <= 1
      ? height[o] + (height[o + 1] - height[o]) * a + (height[o + nx] - height[o]) * b
      : height[o + nx + 1] + (height[o + nx] - height[o + nx + 1]) * (1 - a) + (height[o + 1] - height[o + nx + 1]) * (1 - b);
  };

  // ---- what is inside the border -----------------------------------------------
  // Islets of a few pixels would only be yellow needles.
  const cut = outline ? ringsOf(outline).filter((ring) => area(ring) > 5) : [[[bx, by], [bx + bw, by], [bx + bw, by + bh], [bx, by + bh]]];
  const sheet = (scale, draw, all = false) => {
    const c = document.createElement('canvas');
    c.width = Math.round(bw * scale + 8); c.height = Math.round(bh * scale + 8);
    const g = c.getContext('2d', { willReadFrequently: scale < 2 });
    g.setTransform(scale, 0, 0, scale, 4 - bx * scale, 4 - by * scale);
    const shape = new Path2D((all ? [...cut, ...(inset ? ringsOf(inset) : [])] : cut).map((ring) => 'M' + ring.join('L') + 'Z').join(''));
    draw(g, shape, c);
    return c;
  };
  const maskScale = Math.min(4, 2040 / Math.max(bw, bh));
  const mask = new CanvasTexture(sheet(maskScale, (g, shape) => { g.fillStyle = '#fff'; g.fill(shape); }));
  mask.anisotropy = 4;
  const maskFrom = new Vector2(bx - 4 / maskScale, by - 4 / maskScale), maskSize = new Vector2(mask.image.width / maskScale, mask.image.height / maskScale);

  // ---- light -------------------------------------------------------------------
  const sun = new Vector3(...light).normalize();
  // Flat countries get their slopes shaded more strongly, or nothing would show.
  let sum = 0, count = 0;
  for (let o = 0; o < coarse.height.length - grid.nx - 1; o += 3) {
    const s = Math.hypot(coarse.height[o + 1] - coarse.height[o], coarse.height[o + grid.nx] - coarse.height[o]) * (lift / cell);
    if (s > 0.004) { sum += s * s; count++; }
  }
  const strength = clamp(0.5 / Math.sqrt(sum / Math.max(1, count)), 0.9, 7);
  const lit = refine({ ...coarse, height: daylight(coarse, (lift / cell) * Math.min(strength, 2.2), sun), water: coarse.water }).height;

  // ---- the surface ---------------------------------------------------------------
  const position = new Float32Array(nx * ny * 3), normal = new Float32Array(nx * ny * 3), relief = new Float32Array(nx * ny * 3);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const o = j * nx + i, e = i < nx - 1 ? 1 : 0, w = i ? 1 : 0, s = j < ny - 1 ? nx : 0, n = j ? nx : 0;
      const sx = ((height[o + e] - height[o - w]) / (step * (e + w))) * lift * strength;
      const sz = ((height[o + s] - height[o - n]) / (step * ((s + n) / nx))) * lift * strength;
      const len = Math.hypot(sx, 1, sz);
      position[o * 3] = gx + shift + i * step - cx;
      position[o * 3 + 2] = gy + shift + j * step - cy;
      normal[o * 3] = -sx / len; normal[o * 3 + 1] = 1 / len; normal[o * 3 + 2] = -sz / len;
      relief[o * 3] = height[o]; relief[o * 3 + 1] = lit[o]; relief[o * 3 + 2] = water[o];
    }
  }
  // Only the cells inside the border, widened by one so that no gap opens at the edge.
  const near = (() => {
    if (!outline) {
      const reach = (from, size, at) => at >= from - step && at <= from + size;
      return (i, j) => reach(bx, bw, gx + shift + i * step) && reach(by, bh, gy + shift + j * step);
    }
    const c = sheet(1, (g, shape) => { g.fill(shape); g.lineWidth = cell * 2.4; g.stroke(shape); });
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    return (i, j) => data[(clamp(Math.round(gy + shift + (j + 0.5) * step - by + 4), 0, c.height - 1) * c.width + clamp(Math.round(gx + shift + (i + 0.5) * step - bx + 4), 0, c.width - 1)) * 4 + 3] > 60;
  })();
  const index = [];
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      if (!near(i, j)) continue;
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  const uniforms = Object.fromEntries(['sun', 'shadow', 'contour', 'water', 'shore', 'wall', 'wallShade', 'wallInk', 'ground', 'haze'].map((n) => ['u' + n[0].toUpperCase() + n.slice(1), { value: new Color() }]));
  const ramp = new DataTexture(new Uint8Array(256 * 4), 256, 1);
  ramp.magFilter = ramp.minFilter = LinearFilter;
  ramp.colorSpace = SRGBColorSpace;
  let lowest = Infinity;
  for (const ring of cut) for (const [x, y] of ring) lowest = Math.min(lowest, heightAt(x, y));
  // Thickness of the slab below the lowest point of its edge.
  const foot = Math.max(bw, bh) * thick;
  const floor = lowest * lift - foot;
  Object.assign(uniforms, {
    uInk: { value: 0.5 }, uGroundStrength: { value: 0.4 }, uNight: { value: 0 }, uHazy: { value: hazy }, uFar: { value: new Vector2(0, 1) },
    uLight: { value: sun }, uLift: { value: lift }, uRise: { value: 0 }, uFloor: { value: floor }, uBase: { value: lowest }, uHalf: { value: bw / 2 },
    uContourStep: { value: grid.lines }, uRamp: { value: ramp }, uMask: { value: mask },
    uMaskFrom: { value: maskFrom }, uMaskSize: { value: maskSize }, uCentre: { value: new Vector2(cx, cy) },
  });
  // The land rises in a wave from west to east.
  const RISE = /* glsl */ `
    uniform float uRise, uLift, uFloor, uBase, uHalf;
    float risen(float x) {
      float t = clamp(uRise * 1.7 - (x / uHalf * 0.5 + 0.5) * 0.7, 0.0, 1.0);
      return 1.0 - pow(1.0 - t, 3.0) * (1.0 + 1.6 * t);
    }
    float level(float metres, float x) { return (metres - uBase) * uLift * risen(x) - uFloor * 0.0; }
  `;
  const LINES = /* glsl */ `
    uniform float uContourStep;
    float line(float v, float width) {
      float w = fwidth(v);
      float d = abs(fract(v - 0.5) - 0.5) / max(w, 1e-5);
      return (1.0 - smoothstep(width - 0.5, width + 0.6, d)) * (1.0 - smoothstep(0.2, 0.55, w)) * smoothstep(0.0, 0.0008, w);
    }
    // Heights come in whole metres; the shift keeps plains at 0 m off the 0 m line.
    float contours(float metres) {
      if (abs(metres) < uContourStep * 0.4) return 0.0; // the coast needs no line
      metres += 0.4; return max(line(metres / uContourStep, 0.45) * 0.6, line(metres / uContourStep / 5.0, 0.95)); }
    uniform vec3 uHaze; uniform vec2 uFar; uniform float uHazy;
    vec3 air(vec3 c, float d) { return mix(c, uHaze, smoothstep(uFar.x, uFar.y, d) * uHazy); }
  `;
  const surface = new BufferGeometry();
  surface.setAttribute('position', new BufferAttribute(position, 3));
  surface.setAttribute('normal', new BufferAttribute(normal, 3));
  surface.setAttribute('relief', new BufferAttribute(relief, 3));
  surface.setIndex(index);
  const top = new Mesh(surface, new ShaderMaterial({
    uniforms, transparent: true, premultipliedAlpha: true, depthWrite: true,
    vertexShader: /* glsl */ `
      ${RISE}
      attribute vec3 relief;
      varying vec3 vRelief, vN; varying vec2 vAt; varying float vDepth, vUp;
      void main() {
        vRelief = relief; vN = normal; vAt = position.xz; vUp = risen(position.x);
        vec4 mv = viewMatrix * vec4(position.x, level(relief.x, position.x), position.z, 1.0);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      ${LINES}
      uniform sampler2D uRamp, uMask; uniform vec2 uMaskFrom, uMaskSize, uCentre;
      uniform vec3 uSun, uShadow, uContour, uWater, uShore, uLight; uniform float uInk;
      varying vec3 vRelief, vN; varying vec2 vAt; varying float vDepth, vUp;
      void main() {
        vec2 at = (vAt + uCentre - uMaskFrom) / uMaskSize;
        float m = texture2D(uMask, vec2(at.x, 1.0 - at.y)).a;
        float inside = clamp((m - 0.5) / max(fwidth(m), 0.02) + 0.5, 0.0, 1.0);
        if (inside < 0.02) discard;
        vec3 n = normalize(vN);
        vec3 c = texture2D(uRamp, vec2(sqrt(clamp((vRelief.x - ${LOW.toFixed(1)}) / ${(HIGH - LOW).toFixed(1)}, 0.0, 1.0)), 0.5)).rgb;
        float wet = vRelief.z, edge = fwidth(wet);
        float lake = smoothstep(0.5 - edge, 0.5 + edge, wet);
        float s = clamp(dot(n, uLight), 0.0, 1.0) / uLight.y; // 1 on level ground
        float day = clamp(0.62 * s + 0.1, 0.0, 1.25) * vRelief.y;
        vec3 shaded = c * mix(uShadow, uSun, clamp(day * 1.18 + 0.1, 0.0, 1.0)) * (0.94 + 0.13 * smoothstep(0.75, 1.3, day));
        shaded = mix(shaded, uContour, contours(vRelief.x) * uInk * (1.0 - lake));
        vec3 blue = uWater * mix(0.9, 1.04, clamp(vRelief.y, 0.0, 1.0));
        c = mix(shaded, blue, lake);
        c = mix(c, uShore, (1.0 - smoothstep(0.0, 1.6, abs(wet - 0.5) / max(edge, 1e-4))) * step(0.004, edge) * 0.75);
        gl_FragColor = vec4(air(c, vDepth), 1.0);
        #include <colorspace_fragment>
        gl_FragColor *= inside;
      }`,
  }));
  top.frustumCulled = false;
  scene.add(top);

  // ---- the cut faces --------------------------------------------------------------
  const wall = { position: [], normal: [], high: [], index: [] };
  for (const ring of cut) {
    ring.forEach(([x0, y0], k) => {
      const [x1, y1] = ring[(k + 1) % ring.length], way = Math.hypot(x1 - x0, y1 - y0);
      if (way < 0.01) return;
      const parts = Math.ceil(way / step), nxw = (y1 - y0) / way, nzw = -(x1 - x0) / way;
      for (let i = 0; i <= parts; i++) {
        const x = x0 + ((x1 - x0) * i) / parts, y = y0 + ((y1 - y0) * i) / parts, base = wall.position.length / 3;
        for (const up of [0, 1]) {
          wall.position.push(x - cx, up, y - cy);
          wall.normal.push(nxw, 0, nzw);
          wall.high.push(heightAt(x, y));
        }
        if (i < parts) wall.index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    });
  }
  const sides = new BufferGeometry();
  sides.setAttribute('position', new BufferAttribute(new Float32Array(wall.position), 3));
  sides.setAttribute('normal', new BufferAttribute(new Float32Array(wall.normal), 3));
  sides.setAttribute('high', new BufferAttribute(new Float32Array(wall.high), 1));
  sides.setIndex(wall.index);
  const face = new Mesh(sides, new ShaderMaterial({
    uniforms, side: DoubleSide,
    vertexShader: /* glsl */ `
      ${RISE}
      attribute float high;
      varying float vMetres, vUnder, vDepth; varying vec3 vN;
      void main() {
        float up = risen(position.x), y = level(high, position.x), bottom = (uFloor - uBase * uLift) * up;
        vUnder = (y - bottom) * (1.0 - position.y);
        y = mix(bottom, y, position.y);
        vMetres = y / max(uLift * up, 1e-5) + uBase;
        vN = normal;
        vec4 mv = viewMatrix * vec4(position.x, y, position.z, 1.0);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      ${LINES}
      uniform vec3 uWall, uWallShade, uWallInk, uLight;
      varying float vMetres, vUnder, vDepth; varying vec3 vN;
      void main() {
        vec3 n = normalize(vN);
        float s = clamp(dot(n, normalize(vec3(uLight.x, 0.0, uLight.z))) * 0.5 + 0.5, 0.0, 1.0);
        vec3 c = mix(uWall, uWallShade, (1.0 - s) * 0.42);
        c = mix(c, uWallInk, contours(vMetres) * 0.34);
        c = mix(uWallInk, c, smoothstep(0.7, 1.5, vUnder));
        gl_FragColor = vec4(air(c, vDepth), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  face.frustumCulled = false;
  scene.add(face);

  // ---- a second, plain shape next to it, to compare sizes -----------------------------
  let slab = null;
  if (inset) {
    const shapes = ringsOf(inset).filter((ring) => area(ring) > 5).map((ring) => new Shape(ring.map(([x, y]) => new Vector2(x - cx, y - cy))));
    const geometry = new ExtrudeGeometry(shapes, { depth: foot * 0.8, bevelEnabled: false }).rotateX(Math.PI / 2);
    slab = new Mesh(geometry, new ShaderMaterial({
      uniforms, side: DoubleSide,
      vertexShader: 'varying vec3 vN; void main() { vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uLight; varying vec3 vN;
        void main() { float s = vN.y > 0.5 ? 1.0 : 0.66 + 0.2 * dot(normalize(vN), normalize(vec3(uLight.x, 0.0, uLight.z)));
        gl_FragColor = vec4(vec3(0.687, 0.017, 0.023) * s, 1.0);
        #include <colorspace_fragment>
        }`,
    }));
    scene.add(slab);
  }

  // ---- its shadow on the page --------------------------------------------------------
  const pad = Math.max(bw, bh) * 0.16;
  const soft = sheet(0.6, (g, shape, c) => {
    c.width += pad * 1.2; c.height += pad * 1.2;
    g.setTransform(0.6, 0, 0, 0.6, 4 + pad * 0.6 - bx * 0.6 - 4000, 4 + pad * 0.6 - by * 0.6);
    g.shadowColor = '#fff'; g.shadowBlur = Math.max(bw, bh) * 0.05; g.shadowOffsetX = 4000;
    g.fill(shape);
  }, true);
  const shadowMap = new CanvasTexture(soft);
  const shadow = new Mesh(new PlaneGeometry(soft.width / 0.6, soft.height / 0.6), new ShaderMaterial({
    uniforms: { ...uniforms, uSoft: { value: shadowMap } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D uSoft; uniform vec3 uGround; uniform float uGroundStrength, uRise; varying vec2 vUv;
      void main() { gl_FragColor = vec4(uGround, texture2D(uSoft, vUv).a * uGroundStrength * smoothstep(0.0, 0.7, uRise));
      #include <colorspace_fragment>
      }`,
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = -1;
  scene.add(shadow);

  // ---- camera -----------------------------------------------------------------------
  const { turn = -18, tilt = 56, margin = [0.05, 0.05, 0.05, 0.05], flat = 0.88 } = view; // degrees; margin: top, right, bottom, left
  // Points that have to stay in the picture: the edge at the bottom and what stands on it.
  const hull = [];
  {
    const all = [...cut, ...(inset ? ringsOf(inset) : [])].flat(), skip = Math.max(1, Math.floor(all.length / 120));
    for (const [x, y] of corners(all)) hull.push([x - cx, floor - lowest * lift, y - cy]);
    for (let i = 0; i < all.length; i += skip) hull.push([all[i][0] - cx, (heightAt(...all[i]) - lowest) * lift, all[i][1] - cy]);
    for (const l of [...labels, ...keep]) hull.push([l.x - cx, (heightAt(l.x, l.y) - lowest) * lift + (l.above ?? 0), l.y - cy]);
  }
  let width = 1, tall = 1, alive = true;
  let waiting = 0, driven = false; // the animation frame that is due, and whether the opening draws by itself
  let open = 0, turned = 0, tilted = 0, drift = 0, speed = 0;
  let until = 0, seen = true, last = 0, slow = 0, pixels = 1;
  const eye = new Vector3(), spot = new Vector3(), aim = new Vector3();
  const FOV = Math.tan((24 * rad) / 2);

  /** Points the camera from `azimuth` / `from the vertical`, at a distance. */
  function aimFrom(azimuth, lean, distance) {
    const sa = Math.sin(azimuth), ca = Math.cos(azimuth), sl = Math.sin(lean), cl = Math.cos(lean);
    eye.set(sa * sl, cl, ca * sl).multiplyScalar(distance);
    camera.position.copy(eye);
    camera.up.set(-cl * sa, sl, -cl * ca);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
  }
  /** Distance and shift at which the whole block fits, for this direction. */
  function fit(azimuth, lean) {
    // On a narrow screen the labels stack up, so they get more sky.
    const above = Math.max(margin[0], width / (1 + 2 * BLEED) < 520 ? Math.min(0.36, labels.length * 0.055) : 0);
    const edge = [above, margin[1], margin[2], margin[3]].map((m) => (m + BLEED) / (1 + 2 * BLEED));
    const w = 1 - edge[1] - edge[3], h = 1 - edge[0] - edge[2];
    camera.clearViewOffset();
    let distance = Math.max(bw, bh) * 3, mx = 0, my = 0;
    for (let round = 0; round < 4; round++) {
      aimFrom(azimuth, lean, distance);
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of hull) {
        spot.set(...p).project(camera);
        x0 = Math.min(x0, spot.x); x1 = Math.max(x1, spot.x); y0 = Math.min(y0, spot.y); y1 = Math.max(y1, spot.y);
      }
      const zoom = Math.max((x1 - x0) / 2 / w, (y1 - y0) / 2 / h);
      mx = (x0 + x1) / 2 / zoom; my = (y0 + y1) / 2 / zoom;
      distance *= zoom;
    }
    return { distance, mx: mx - (edge[3] - edge[1]), my: my - (edge[2] - edge[0]) };
  }

  const listeners = [];
  function draw() {
    if (!alive || width < 2) return;
    const now = performance.now();
    // From the flat map (0) to the tilted block (1).
    const t = ease(clamp(open));
    const azimuth = ((turn * t) + turned + drift * t) * rad, lean = clamp((tilt + tilted) * t, 0, 80) * rad;
    const full = fit(azimuth, Math.max(lean, 0.001));
    const scale = (Math.min(width / bw, tall / bh) * flat) / (1 + 2 * BLEED); // pixels per unit in the flat drawing
    const start = tall / scale / (2 * FOV);
    const distance = Math.exp(Math.log(start) * (1 - t) + Math.log(full.distance) * t);
    pixels = tall / distance / (2 * FOV);
    aimFrom(azimuth, lean, distance);
    camera.setViewOffset(width, tall, (full.mx * width * t) / 2, (-full.my * tall * t) / 2, width, tall);
    camera.updateMatrixWorld();
    uniforms.uRise.value = open;
    uniforms.uFar.value.set(distance - Math.max(bw, bh) * 0.1, distance + Math.max(bw, bh) * 0.75);
    shadow.position.y = (floor - lowest * lift) * clamp(open * 2) - 0.6;
    if (slab) { slab.scale.y = clamp(open * 2, 0.01, 1); slab.position.y = (floor - lowest * lift) * clamp(open * 2) + foot * 0.8 * slab.scale.y; }
    for (const l of listeners) l(t, now);
    renderer.render(scene, camera);
    place(t);
    if (speed) {
      turned += speed; speed *= 0.93;
      if (Math.abs(speed) < 0.02) speed = 0;
      invalidate();
    }
    // Figures keep moving for a while after the last touch, unless this machine is too slow for it.
    if (listeners.length && seen && now < until) {
      slow = slow * 0.95 + Math.min(200, now - last) * 0.05;
      if (slow > 48) until = 0; else if (!driven) invalidate();
    }
    last = now;
  }
  const invalidate = () => { if (alive) waiting ||= requestAnimationFrame(() => { waiting = 0; if (!driven) draw(); }); };

  /** Where a point of the drawing appears on the canvas, in CSS pixels. */
  function project(x, y, above = 0) {
    spot.set(x - cx, (heightAt(x, y) - lowest) * lift + above, y - cy).project(camera);
    return [(spot.x * 0.5 + 0.5) * width, (0.5 - spot.y * 0.5) * tall];
  }

  /** Puts the labels on their poles and lifts those that would overlap. */
  function place(t) {
    const placed = [];
    const list = labels.map((l) => ({ l, at: project(l.x, l.y, l.above ?? 0) }));
    list.sort((a, b) => (b.l.weight ?? 0) - (a.l.weight ?? 0) || b.at[1] - a.at[1]);
    for (const { l, at: [x, y] } of list) {
      l.w ??= l.el.offsetWidth; l.h ??= l.el.offsetHeight;
      // `lean` puts the plate to the left (-1) or right (1) of its pole.
      const half = l.w / 2 + 3, left = clamp(x + (l.lean ?? 0) * (l.w / 2 - 12), half, width - half);
      let stem = l.stem ?? 26, clear = false;
      for (let tries = 0; tries < 9 && !clear; tries++) {
        const top = y - stem - l.h;
        clear = top >= 0 && placed.every((p) => Math.abs(p.left - left) > p.half + half || top > p.top + p.h + 3 || top + l.h + 3 < p.top);
        if (!clear) stem += top < 0 ? -9 : 11;
      }
      const show = clear && t > 0.55;
      l.el.style.opacity = show ? 1 : 0;
      l.el.style.left = `${(left - l.w / 2).toFixed(1)}px`;
      l.el.style.top = `${(y - stem - l.h).toFixed(1)}px`;
      l.el.style.setProperty('--stem', `${stem}px`);
      l.el.style.setProperty('--foot', `${(x - left + l.w / 2).toFixed(1)}px`);
      if (clear) placed.push({ left, half, top: y - stem - l.h, h: l.h });
    }
  }

  function resize() {
    width = canvas.clientWidth; tall = canvas.clientHeight;
    if (width < 2) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3.2e6 / (width * tall))));
    renderer.setSize(width, tall, false);
    camera.aspect = width / tall;
    camera.updateProjectionMatrix();
    for (const l of labels) { l.w = undefined; l.h = undefined; }
    invalidate();
  }
  function setTheme(name) {
    const colours = THEMES[name] ?? THEMES.light;
    for (const [key, value] of Object.entries(colours)) {
      if (Array.isArray(value)) continue;
      const u = uniforms['u' + key[0].toUpperCase() + key.slice(1)];
      if (typeof value === 'number') u.value = value; else u.value.set(value);
    }
    const stops = alpine ? colours.alpine : colours.ramp;
    const a = new Color(), b = new Color(), data = ramp.image.data;
    for (let i = 0; i < 256; i++) {
      const metres = LOW + (i / 255) ** 2 * (HIGH - LOW);
      let k = 1;
      while (k < stops.length - 1 && stops[k][0] < metres) k++;
      const [m0, c0] = stops[k - 1], [m1, c1] = stops[k];
      a.set(c0).lerp(b.set(c1), clamp((metres - m0) / (m1 - m0))).convertLinearToSRGB();
      data.set([a.r * 255, a.g * 255, a.b * 255, 255], i * 4);
    }
    ramp.needsUpdate = true;
    invalidate();
  }

  setTheme(theme);
  resize();
  const api = {
    scene, uniforms, lift, project, resize, setTheme, invalidate, drawNow: draw,
    /** Point on the ground in the scene, for things that stand on it. */
    ground: (x, y) => new Vector3(x - cx, (heightAt(x, y) - lowest) * lift, y - cy),
    /** Called before every picture: (share of the opening that is done, time in ms). */
    each: (fn) => listeners.push(fn),
    /** Keeps the figures moving for the next 20 seconds. */
    wake() { if (!listeners.length) return; until = performance.now() + 20000; slow = 16; invalidate(); },
    visible(yes) { seen = yes; if (yes) invalidate(); },
    get open() { return open; },
    get size() { return [width, tall]; },
    camera,
    /** Pixels per drawing unit in the middle of the block. */
    get scale() { return pixels; },
    /** Rises out of the map. */
    rise(ms = 2600) {
      let start = 0;
      driven = true;
      return new Promise((done) => {
        const go = (now) => {
          if (!alive) return done();
          start ||= now;
          open = clamp((now - start) / ms);
          draw();
          if (open < 1) requestAnimationFrame(go); else { driven = false; invalidate(); done(); }
        };
        requestAnimationFrame(go);
      });
    },
    show() { open = 1; invalidate(); },
    drag(dx, dy = 0) { speed = 0; turned += dx; tilted = clamp(tilted + dy, 14 - tilt, 78 - tilt); invalidate(); },
    fling(v) { speed = Math.abs(v) > 0.15 ? clamp(v, -6, 6) : 0; invalidate(); },
    /** Scrolling turns the block a little. */
    sway(degrees) { if (Math.abs(degrees - drift) > 0.05) { drift = degrees; invalidate(); } },
    destroy() { alive = false; renderer.dispose(); },
  };
  // The block works without its figures.
  dress?.(api).catch((error) => console.warn('Figures not available.', error));
  return api;
}
