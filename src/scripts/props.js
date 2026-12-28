/**
 * The models from Blender (scripts/blender/props.py), lit like the painted
 * landscape around them, and the runner's gait.
 *
 * Every face carries its colour in the vertex colour. Its alpha says how it is
 * lit: 1 shaded, 0.5 plain colour (signs), 0 a window that glows at night.
 */
import { DoubleSide, Group, ShaderMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** `haze` is GLSL for `vec3 haze(vec3 colour, float depth)`; leave it out for no haze. */
export function propMaterial(uniforms, haze = 'vec3 haze(vec3 c, float d) { return c; }') {
  return new ShaderMaterial({
    uniforms,
    side: DoubleSide,
    vertexColors: true,
    vertexShader: /* glsl */ `
      varying vec4 vPaint; varying vec3 vWorld; varying float vDepth;
      void main() {
        vPaint = vec4(color);
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vec4 mv = viewMatrix * w;
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      ${haze}
      uniform vec3 uSun, uShadow, uLight; uniform float uNight;
      varying vec4 vPaint; varying vec3 vWorld; varying float vDepth;
      void main() {
        // Flat shading: the normal comes from the face itself.
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        float s = clamp(dot(n, uLight) * 0.52 + 0.56 + 0.1 * n.y, 0.0, 1.0);
        if (vPaint.a < 0.9 && vPaint.a > 0.3) s = 0.95;
        vec3 c = vPaint.rgb * mix(uShadow, uSun * 1.1, s) * (1.0 + 0.35 * uNight);
        if (vPaint.a < 0.3) c = mix(c, vec3(1.0, 0.66, 0.24), uNight);
        gl_FragColor = vec4(haze(c, vDepth), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Loads a model file; `copy(name)` returns a fresh copy of one model. */
export async function loadProps(url, material) {
  const { scene } = await new GLTFLoader().loadAsync(url);
  scene.traverse((node) => { if (node.isMesh) node.material = material; });
  return {
    copy(name) {
      const found = scene.getObjectByName(name);
      if (!found) throw new Error(`No model called "${name}" in ${url}`);
      const holder = new Group();
      holder.add(found.clone(true));
      return holder;
    },
  };
}

// ---- running ------------------------------------------------------------------
// Joint angles in degrees over one stride. 0 is the moment the foot lands.
export const STRIDE = {
  hip: [[0, 30], [0.15, 12], [0.36, -21], [0.5, -10], [0.68, 28], [0.84, 45], [1, 30]],
  knee: [[0, 14], [0.15, 38], [0.36, 13], [0.5, 64], [0.65, 106], [0.84, 54], [0.95, 17], [1, 14]],
  ankle: [[0, 4], [0.15, 18], [0.36, -28], [0.5, -20], [0.72, 2], [1, 4]],
  shoulder: [[0, -40], [0.5, 32], [1, -40]],
  elbow: [[0, 82], [0.5, 104], [1, 82]],
};
const rad = Math.PI / 180;
export function joint(keys, t) {
  t -= Math.floor(t);
  let i = 1;
  while (keys[i][0] < t) i++;
  const [a, x] = keys[i - 1], [b, y] = keys[i];
  return x + ((y - x) * (1 - Math.cos((Math.PI * (t - a)) / (b - a)))) / 2;
}
const THIGH = 0.43, SHIN = 0.41, HIP = 0.91;

export class Runner {
  constructor(model) {
    this.group = model;
    const part = (name) => model.getObjectByName(name);
    this.root = part('runner');
    this.hips = part('hips');
    this.torso = part('torso');
    this.head = part('head');
    this.sides = ['L', 'R'].map((s) => ({ leg: part('leg' + s), shin: part('shin' + s), foot: part('foot' + s), arm: part('arm' + s), fore: part('fore' + s) }));
    this.pose(0, 0);
  }

  /** `t` counts strides, `effort` blends from standing (0) to running (1), `cheer` lifts the arms. */
  pose(t, effort, cheer = 0) {
    const mix = (rest, run) => (rest + (run - rest) * effort) * rad;
    const lift = (value, up) => value + (up * rad - value) * cheer * (1 - effort);
    let lowest = 0;
    this.sides.forEach((side, k) => {
      const at = t + k * 0.5;
      const hip = mix(k ? 3 : -2, joint(STRIDE.hip, at)), knee = mix(4, joint(STRIDE.knee, at)), ankle = mix(k ? 1 : 6, joint(STRIDE.ankle, at));
      side.leg.rotation.x = -hip;
      side.shin.rotation.x = knee;
      side.foot.rotation.x = -ankle;
      side.arm.rotation.x = lift(-mix(4, joint(STRIDE.shoulder, at)), -8);
      side.arm.rotation.z = (k ? -1 : 1) * lift(mix(7, 11), 152);
      side.fore.rotation.x = lift(-mix(16, joint(STRIDE.elbow, at)), -14);
      // How far down does this foot reach? The lower one stands on the ground.
      const a = -hip, b = a + knee, c = b - ankle;
      const heel = -0.075 * Math.cos(c) + 0.08 * Math.sin(c), toe = -0.075 * Math.cos(c) - 0.19 * Math.sin(c);
      lowest = Math.min(lowest, -THIGH * Math.cos(a) - SHIN * Math.cos(b) + Math.min(heel, toe));
    });
    // Both feet leave the ground twice per stride.
    const half = (t * 2) % 1, air = half > 0.72 ? Math.sin(((half - 0.72) / 0.28) * Math.PI) : 0;
    this.root.position.y = -(HIP + lowest) + air * 0.07 * effort;
    const twist = Math.sin((t + 0.02) * 2 * Math.PI) * 9 * effort * rad;
    this.hips.rotation.y = -twist * 0.5;
    this.torso.rotation.set(9 * effort * rad, twist * 1.4, 0);
    this.head.rotation.set(-6 * effort * rad, -twist * 0.9, 0);
  }
}

/** A soft shadow that lies on the ground: points and darkness for one ellipse. */
export function shadowPatch({ x, z, radius, height = 0, light, ground, strength = 0.34, rings = 4, sides = 18 }) {
  const flat = Math.hypot(light.x, light.z), dx = -light.x / flat, dz = -light.z / flat;
  const reach = height * 0.34;
  const long = radius + reach, cx = x + dx * reach, cz = z + dz * reach;
  const position = [], dark = [], index = [];
  const point = (u, v, d) => {
    const px = cx + dx * u * long - dz * v * radius, pz = cz + dz * u * long + dx * v * radius;
    position.push(px, ground(px, pz) + 0.07, pz);
    dark.push(d);
  };
  point(0, 0, strength);
  for (let r = 1; r <= rings; r++) {
    const f = r / rings;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      point(Math.cos(a) * f, Math.sin(a) * f, strength * (1 - f * f) ** 1.3);
    }
  }
  const id = (r, i) => (r === 0 ? 0 : 1 + (r - 1) * sides + (i % sides));
  for (let r = 0; r < rings; r++) for (let i = 0; i < sides; i++) {
    if (r === 0) index.push(0, id(1, i + 1), id(1, i));
    else index.push(id(r, i), id(r, i + 1), id(r + 1, i), id(r, i + 1), id(r + 1, i + 1), id(r + 1, i));
  }
  return { position, dark, index };
}

export const facing = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
export const UP = new Vector3(0, 1, 0);
