/**
 * The athlete on the character sheet. A plaster body with the contour lines of
 * the map; arms, thighs, calves and torso fill up with the colour of their sport
 * and get a little stronger with it. Swims, rides, runs or lifts when asked to.
 *
 * The body comes from scripts/blender/athlete.py. It stands on a block of real
 * terrain (relief.js) and uses the light of that map.
 */
import {
  BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, Euler, Group, Matrix4, Mesh, MinEquation, Object3D, OneFactor, Quaternion,
  ShaderMaterial, Vector2, Vector3,
} from 'three';
import { decodeFigure } from '../lib/figure-data.js';
import { STRIDE, joint } from './props.js';

const rad = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);
const PARTS = ['swim', 'bike', 'run', 'strength'];
/** How much of the growth of its part a bone carries. */
const GROWS = {
  hips: ['bike', 1], spine: ['strength', 1], chest: ['strength', 1], neck: ['strength', 0.7], cla: ['strength', 1],
  arm: ['swim', 1], fore: ['swim', 1], hand: ['swim', 1], leg: ['bike', 1], shin: ['run', 1],
};
const plain = (name) => name.replace(/[LR]$/, '');

// ---- poses: degrees around x, y and z per joint, on top of standing upright ------------
const wrap = (a) => a - 360 * Math.round(a / 360);
const SIDES = ['L', 'R'];
/** Seen from the side: the angles of hip, knee and foot that bring the ankle from `hip` to a place. `tip`: toes down, `lean`: of the hips. */
function leg(rest, hip, y, z, tip, lean) {
  const thigh = rest.legL.y - rest.shinL.y, shin = rest.shinL.y - rest.footL.y;
  const down = hip.y - y, ahead = z - hip.z, far = Math.min(Math.hypot(down, ahead), thigh + shin - 0.002);
  const up = Math.atan2(ahead, down) + Math.acos((thigh ** 2 + far ** 2 - shin ** 2) / (2 * thigh * far));
  const bend = Math.PI - Math.acos((thigh ** 2 + shin ** 2 - far ** 2) / (2 * thigh * shin));
  return { leg: [-up / rad - lean, 0, 0], shin: [bend / rad, 0, 0], foot: [tip + (up - bend) / rad, 0, 0] };
}
/** On the bike: where the hip joint is, how far the hips and the back lean, and one turn of the pedals in seconds. */
const BIKE = { hip: { y: 1.035, z: -0.15 }, lean: 38, back: 20, crank: 0.17, turn: 0.72 };
/** At the bottom of a squat: the hip joint and the lean. `bar`: where it lies on the back, `grip`: how far out the hands are, `wide`: how far the legs are apart, in degrees. */
const SQUAT = { hip: { y: 0.50, z: -0.23 }, lean: 42, bar: [0, 1.505, -0.075], grip: 0.47, wide: 7, seconds: 3.6 };
const mix = (a, b, t) => a + (b - a) * t;
const POSES = {
  stand: (s) => {
    const breath = Math.sin(s * 1.5), way = Math.sin(s * 0.43);
    return { hips: [0, way * 1.2, way * 0.8], torso: [breath * 0.5, -way * 1.5, -way * 0.8], legL: [0, 0, -way * 0.8], legR: [0, 0, -way * 0.8], armL: [-2, 0, 2 + breath * 0.6], armR: [-2, 0, -2 - breath * 0.6], foreL: [-6, 0, 0], foreR: [-6, 0, 0] };
  },
  run: (s) => {
    const t = s * 1.36, out = {}, twist = Math.sin((t + 0.02) * 2 * Math.PI) * 9;
    SIDES.forEach((side, k) => {
      const at = t + k * 0.5, way = k ? -1 : 1;
      out['leg' + side] = [-joint(STRIDE.hip, at), 0, -way * 1.5];
      out['shin' + side] = [joint(STRIDE.knee, at), 0, 0];
      out['foot' + side] = [-joint(STRIDE.ankle, at), 0, 0];
      out['arm' + side] = [-joint(STRIDE.shoulder, at), 0, way * 9];
      out['fore' + side] = [-joint(STRIDE.elbow, at) + 12, way * 14, 0];
    });
    const half = (t * 2) % 1;
    return { ...out, yaw: 24, hips: [0, -twist * 0.5, 0], torso: [9, twist * 1.4, 0], head: [-6, -twist * 0.9, 0], air: half > 0.72 ? Math.sin(((half - 0.72) / 0.28) * Math.PI) * 0.06 : 0 };
  },
  // The front crawl, on dry land.
  swim: (s) => {
    const t = s * 0.62, out = {}, roll = Math.sin(t * 2 * Math.PI) * 24;
    SIDES.forEach((side, k) => {
      const at = t + k * 0.5, way = k ? -1 : 1, turn = at - Math.floor(at); // 0: the hand is at the thigh
      const over = turn < 0.45 ? turn / 0.45 : 0, bent = Math.sin(over * Math.PI) * 78 + (turn > 0.5 ? Math.sin(((turn - 0.5) / 0.5) * Math.PI) * 62 : 0);
      out['arm' + side] = [wrap((turn < 0.45 ? (turn / 0.45) * 195 : 195 + ((turn - 0.45) / 0.55) * 165)), 0, way * (8 + Math.sin(over * Math.PI) * 26)];
      out['fore' + side] = [-bent, 0, 0];
      out['leg' + side] = [-24 - 2 * way, 0, -way * 2];
      out['shin' + side] = [30, 0, 0];
      out['foot' + side] = [-6, 0, 0];
    });
    return { ...out, yaw: 30, hips: [28, 0, 0], torso: [32, roll, 0], head: [-34, -roll * 0.9 + (roll > 12 ? 22 : 0), 0] };
  },
  // Both legs follow the pedals; the arms stay on the bars (see `reach` below).
  bike: (s, { rest, arms }) => {
    const out = { ...arms };
    SIDES.forEach((side, k) => {
      const a = ((s / BIKE.turn) + k * 0.5) * 2 * Math.PI, tip = 17 + 7 * Math.cos(a), sin = Math.sin(tip * rad), cos = Math.cos(tip * rad);
      // The ball of the foot is on the pedal.
      const y = rest.crank.y + BIKE.crank * Math.cos(a) + 0.012 + rest.footL.y * cos + 0.13 * sin;
      const z = BIKE.crank * Math.sin(a) + rest.footL.y * sin - 0.13 * cos;
      for (const [joint_, turn] of Object.entries(leg(rest, BIKE.hip, y, z, tip, BIKE.lean))) out[joint_ + side] = turn;
    });
    return { ...out, yaw: 58, hips: [BIKE.lean, 0, 0], torso: [BIKE.back, 0, 0], head: [-46, 0, 0], sit: [BIKE.hip.y - rest.legL.y, BIKE.hip.z - rest.legL.z], turns: s / BIKE.turn };
  },
  // A squat: down until the thighs are level, and up again, with the bar above the middle of the feet.
  strength: (s, { rest, back }) => {
    const t = (s % SQUAT.seconds) / SQUAT.seconds, deep = smooth(t < 0.12 ? 0 : t < 0.5 ? (t - 0.12) / 0.38 : t < 0.56 ? 1 : t < 0.88 ? 1 - (t - 0.56) / 0.32 : 0);
    const hip = { y: mix(rest.legL.y - 0.004, SQUAT.hip.y, deep), z: mix(rest.legL.z - 0.02, SQUAT.hip.z, deep) }, lean = mix(5, SQUAT.lean, deep);
    const out = { ...back }, legs = leg(rest, hip, rest.footL.y, rest.footL.z, 0, lean * 0.8), up = (legs.leg[0] + lean * 0.8) * rad;
    SIDES.forEach((side, k) => {
      const wide = k ? -SQUAT.wide : SQUAT.wide;
      out['leg' + side] = [legs.leg[0], 0, wide];
      out['shin' + side] = legs.shin;
      out['foot' + side] = [legs.foot[0], wide * (Math.sin(up) + 1.6), -wide * Math.cos(up)]; // flat on the ground, toes out
    });
    return { ...out, yaw: 36, hips: [lean * 0.8, 0, 0], torso: [lean * 0.2, 0, 0], head: [-lean * 0.35, 0, 0], sit: [hip.y - rest.legL.y, hip.z - rest.legL.z] };
  },
};
const JOINTS = ['hips', 'torso', 'head', ...SIDES.flatMap((s) => ['arm', 'fore', 'leg', 'shin', 'foot'].map((j) => j + s))];

// ---- material ------------------------------------------------------------------------
const SKIN = /* glsl */ `
  attribute vec3 bone, weight, grow; attribute vec4 paint;
  uniform mat4 uBones[BONES]; uniform float uGrow[BONES];
  mat4 skin() { return weight.x * uBones[int(bone.x)] + weight.y * uBones[int(bone.y)] + weight.z * uBones[int(bone.z)]; }
  vec3 body() { return position + grow * (weight.x * uGrow[int(bone.x)] + weight.y * uGrow[int(bone.y)] + weight.z * uGrow[int(bone.z)]); }
`;
const LOOK = {
  uniforms: {},
  vertexShader: /* glsl */ `
    ${SKIN}
    varying vec3 vN, vAt, vEye; varying float vShade; flat varying int vPart, vStuff;
    void main() {
      mat4 m = skin();
      vec4 w = m * vec4(body(), 1.0);
      vN = mat3(m) * normal; vAt = position; vEye = cameraPosition - w.xyz;
      vShade = paint.x / 255.0; vPart = int(paint.y); vStuff = int(paint.z);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uSun, uShadow, uLines, uLight; uniform float uNight;
    uniform vec3 uPaint[4], uPlaster[8]; uniform float uFill[4]; uniform vec2 uReach[4];
    varying vec3 vN, vAt, vEye; varying float vShade; flat varying int vPart, vStuff;
    float line(float v, float width) {
      float w = fwidth(v), d = abs(fract(v - 0.5) - 0.5) / max(w, 1e-5);
      return (1.0 - smoothstep(width - 0.5, width + 0.6, d)) * (1.0 - smoothstep(0.16, 0.42, w));
    }
    void main() {
      vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), eye = normalize(vEye);
      vec3 c = uPlaster[vStuff];
      bool dark = vStuff == 2;
      float mark = 0.0;
      if (vPart > 0 && !dark) {
        int k = vPart - 1;
        float top = mix(uReach[k].x, uReach[k].y, uFill[k]), h = vAt.y - top, w = max(fwidth(vAt.y), 1e-5);
        float full = step(0.0005, uFill[k]);
        c = mix(c, uPaint[k], clamp(0.5 - h / w, 0.0, 1.0) * full);
        mark = (1.0 - smoothstep(0.7, 1.7, abs(h) / w)) * full * step(uFill[k], 0.999);
      }
      float s = clamp(dot(n, uLight) * 0.6 + 0.42 + 0.07 * n.y, 0.0, 1.0) * mix(0.45, 1.0, vShade);
      vec3 lit = c * mix(uShadow, uSun * 1.12, s) * mix(0.72, 1.0, vShade) * (1.0 + 0.5 * uNight);
      float lines = max(line(vAt.y / 0.02, 0.35) * 0.62, line(vAt.y / 0.1, 0.8));
      lit = mix(lit, uLines, lines * (dark ? 0.0 : 0.45));
      lit = mix(lit, vec3(0.0), mark);
      if (dark) {
        float shine = pow(clamp(dot(reflect(-eye, n), uLight), 0.0, 1.0), 24.0);
        lit = mix(vec3(0.012), vec3(0.09), s) + shine * 0.6 * uSun;
      }
      // A little light around the edge keeps the body off the background.
      lit += uSun * 0.10 * pow(1.0 - clamp(dot(n, eye), 0.0, 1.0), 3.0) * vShade;
      // The yellow diamond that says "me" everywhere on this site.
      if (vPart == 4 && vStuff == 1 && n.z > -2.0 && vAt.z > 0.0) {
        float d = abs(vAt.x) + abs(vAt.y - 1.315), w = max(fwidth(d), 1e-5);
        lit = mix(lit, vec3(0.0), clamp((0.062 - d) / w + 0.5, 0.0, 1.0));
        lit = mix(lit, vec3(1.0, 0.578, 0.0) * mix(0.55, 1.0, s), clamp((0.050 - d) / w + 0.5, 0.0, 1.0));
      }
      gl_FragColor = vec4(lit, 1.0);
      #include <colorspace_fragment>
    }`,
};
/** The shadow is the same body, pressed flat on the ground along the light. */
const SHADOW = {
  vertexShader: /* glsl */ `
    ${SKIN}
    uniform vec3 uLight; uniform float uLand;
    varying vec3 vWorld;
    void main() {
      vec4 w = skin() * vec4(body(), 1.0);
      w.xz -= uLight.xz / uLight.y * (w.y - uLand);
      w.y = uLand;
      vWorld = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
      gl_Position.z -= 0.0006 * gl_Position.w;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uShadowInk; uniform vec2 uEdge; varying vec3 vWorld;
    void main() {
      if (abs(vWorld.x) > uEdge.x || abs(vWorld.z) > uEdge.y) discard;
      gl_FragColor = vec4(uShadowInk, 1.0);
      #include <colorspace_fragment>
    }`,
};

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/**
 * `at`: where it stands on the map. `size`: drawing units per metre. `turn`: degrees.
 * `levels`: 0 to 100 per part, null while there is no number.
 */
export const dressAthlete = ({ url, at, size, turn, levels, edge }, root, calm) => async (api) => {
  const bytes = await new Response((await fetch(url)).body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  const figure = decodeFigure(new Uint8Array(bytes));

  // ---- skeleton
  const holder = new Group();
  const joints = {}, rest = {};
  const bones = figure.bones.map((b, i) => {
    const node = new Object3D(), parent = figure.bones[b.parent];
    node.position.set(...(parent ? b.at.map((v, k) => v - parent.at[k]) : b.at));
    joints[b.name] = node;
    rest[b.name] = new Vector3(...b.at);
    (parent ? joints[parent.name] : holder).add(node);
    return { node, back: new Matrix4().makeTranslation(...b.at.map((v) => -v)), grows: GROWS[plain(b.name)] };
  });
  api.scene.add(holder);

  // ---- body
  const n = figure.position.length / 3, paint = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) paint.set([figure.shade[i], figure.part[i], figure.stuff[i], 0], i * 4);
  const geometry = new BufferGeometry();
  for (const [name, size_] of [['position', 3], ['normal', 3], ['bone', 3], ['weight', 3], ['grow', 3]]) geometry.setAttribute(name, new BufferAttribute(figure[name], size_, name === 'weight'));
  geometry.setAttribute('paint', new BufferAttribute(paint, 4));
  geometry.setIndex(new BufferAttribute(figure.index, 1));
  const own = {
    uBones: { value: bones.map(() => new Matrix4()) }, uGrow: { value: bones.map(() => 0) },
    uFill: { value: [0, 0, 0, 0] }, uReach: { value: PARTS.map((p) => new Vector2(...figure.reach[p])) },
    uPaint: { value: PARTS.map(() => new Color()) },
    uPlaster: { value: ['#f8f2e6', '#dfe1da', '#111111', '#ffffff', '#ffc800', '#cfc6b6', '#d8232a', '#8b9497'].map((c) => new Color(c)) },
    uShadowInk: { value: new Color() }, uLines: { value: new Color() }, uLand: { value: 0 }, uEdge: { value: new Vector2(...edge) },
  };
  const defines = { BONES: bones.length }, uniforms = { ...api.uniforms, ...own };
  const body = new Mesh(geometry, new ShaderMaterial({ ...LOOK, uniforms, defines, side: DoubleSide }));
  const shadow = new Mesh(geometry, new ShaderMaterial({
    ...SHADOW, uniforms, defines, side: DoubleSide, depthWrite: false, transparent: true,
    blending: CustomBlending, blendEquation: MinEquation, blendSrc: OneFactor, blendDst: OneFactor,
  }));
  body.frustumCulled = shadow.frustumCulled = false;
  shadow.renderOrder = 1; body.renderOrder = 2;
  api.scene.add(shadow, body);

  let night = null;
  const dye = () => {
    if (night === api.uniforms.uNight.value) return;
    night = api.uniforms.uNight.value;
    PARTS.forEach((p, i) => own.uPaint.value[i].set(css(`--${p}`)));
    own.uShadowInk.value.set(night ? '#1c3a3a' : '#8fae86');
    own.uLines.value.set(night ? '#1d3c50' : '#8f5f33');
  };

  // ---- moving
  const share = Object.fromEntries(Object.keys(POSES).map((k) => [k, k === 'stand' ? 1 : 0])), since = {};
  const degrees = (q) => new Euler().setFromQuaternion(q).toArray().slice(0, 3).map((a) => a / rad);
  /** Degrees for a bone that point it at a place, with everything before it already posed. */
  const reach = (bone, child, target) => {
    const from = rest[child].clone().sub(rest[bone]).normalize(), parent = joints[bone].parent;
    const to = joints[bone].getWorldPosition(new Vector3()).negate().add(target).normalize().applyQuaternion(parent.getWorldQuaternion(new Quaternion()).invert());
    joints[bone].quaternion.setFromUnitVectors(from, to);
    holder.updateMatrixWorld(true);
    return degrees(joints[bone].quaternion);
  };
  /** A turn that brings a direction, and a second one square to it, to two others. */
  const turnTo = (...pairs) => {
    const [from, to] = [0, 1].map((k) => {
      const y = pairs[0][k].clone().normalize(), x = pairs[1][k].clone().addScaledVector(y, -pairs[1][k].dot(y)).normalize();
      return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)));
    });
    return to.multiply(from.invert());
  };
  /** Bends an arm so that the hand closes around a bar at `grip`, with the elbow pointing to `down`. */
  const hold = (side, grip, down) => {
    const x = side === 'L' ? 1 : -1, shoulder = rest['arm' + side], elbow = rest['fore' + side];
    const palm = rest['hand' + side].clone().add(new Vector3(-0.026 * x, -0.082, 0));
    const a = elbow.distanceTo(shoulder), b = palm.distanceTo(elbow), way = grip.clone().sub(shoulder), far = way.length();
    way.normalize();
    const along = (a * a - b * b + far * far) / (2 * far), out = down.clone().addScaledVector(way, -down.dot(way)).normalize();
    const bent = shoulder.clone().addScaledVector(way, along).addScaledVector(out, Math.sqrt(a * a - along * along));
    const upper = bent.clone().sub(shoulder), lower = grip.clone().sub(bent);
    const whole = turnTo([elbow.clone().sub(shoulder), upper], [new Vector3(-1, 0, 0), upper.clone().cross(lower)]);
    // The shoulder only takes a part of the twist, the elbow the rest: the skin stays smooth that way.
    const first = new Quaternion().setFromUnitVectors(elbow.clone().sub(shoulder).normalize(), upper.clone().normalize()).slerp(whole, 0.4);
    const second = turnTo([palm.sub(elbow), lower], [new Vector3(0.208 * x, 0, -0.978), new Vector3(x, 0, 0)]);
    return { ['arm' + side]: degrees(first), ['fore' + side]: degrees(first.invert().multiply(second)) };
  };
  const bar = new Vector3(...SQUAT.bar);
  const kit = { rest, arms: {}, back: Object.assign({}, ...SIDES.map((side, k) => hold(side, bar.clone().setX(k ? -SQUAT.grip : SQUAT.grip), new Vector3(0, -1, -0.35)))) };
  joints.hips.position.set(0, BIKE.hip.y + rest.hips.y - rest.legL.y, BIKE.hip.z);
  joints.hips.rotation.x = BIKE.lean * rad;
  joints.spine.rotation.x = joints.chest.rotation.x = (BIKE.back / 2) * rad;
  holder.updateMatrixWorld(true);
  SIDES.forEach((side, k) => {
    const x = k ? -1 : 1;
    kit.arms['arm' + side] = reach('arm' + side, 'fore' + side, new Vector3(0.112 * x, 1.0, 0.31));
    kit.arms['fore' + side] = reach('fore' + side, 'hand' + side, new Vector3(0.05 * x, 1.045, 0.7));
  });
  const GEAR = { bike: 'bike', crank: 'bike', wheelF: 'bike', wheelB: 'bike', bell: 'strength' };

  let want = 'stand', until = 0, began = 0, last = 0, look = 0, lookTo = 0;
  /** Starts a movement; without `seconds` it goes on until the next one. */
  const move = (name, seconds = 0) => {
    if (calm || !POSES[name]) return;
    want = name; until = seconds ? performance.now() + seconds * 1000 : 0;
    api.wake();
  };
  const sole = [new Vector3(0, 0, -0.07), new Vector3(0, 0, 0.17)], spot = new Vector3();
  const pose = (s) => {
    let air = 0, yaw = 0, turns = 0, sitY = 0, sitZ = 0;
    const sum = Object.fromEntries(JOINTS.map((j) => [j, [0, 0, 0]]));
    for (const [name, part] of Object.entries(share)) {
      if (part < 0.001) { delete since[name]; continue; }
      since[name] ??= s;
      const one = POSES[name](name === 'stand' ? s : s - since[name], kit);
      for (const j of JOINTS) if (one[j]) for (let k = 0; k < 3; k++) sum[j][k] += one[j][k] * part * rad;
      air += (one.air ?? 0) * part;
      yaw += (one.yaw ?? 0) * part;
      turns = one.turns ?? turns;
      if (one.sit) { sitY += one.sit[0] * part; sitZ += one.sit[1] * part; }
    }
    const set = (bone, [x, y, z], f = 1) => joints[bone].rotation.set(x * f, y * f, z * f);
    set('hips', sum.hips); set('spine', sum.torso, 0.5); set('chest', sum.torso, 0.5);
    sum.head[1] += look * share.stand * rad;
    set('neck', sum.head, 0.4); set('head', sum.head, 0.6);
    for (const side of SIDES) for (const j of ['arm', 'fore', 'leg', 'shin', 'foot']) set(j + side, sum[j + side]);
    joints.hips.position.set(rest.hips.x, rest.hips.y + sitY, rest.hips.z + sitZ);
    for (const [name, move_] of Object.entries(GEAR)) joints[name].scale.setScalar(smooth(share[move_]) + 1e-5);
    joints.crank.rotation.x = turns * 2 * Math.PI;
    joints.wheelF.rotation.x = joints.wheelB.rotation.x = turns * 5.2;
    // The lower foot stands on the ground, unless it is on a pedal.
    holder.position.copy(ground);
    holder.rotation.y = (turn + yaw) * rad;
    holder.updateMatrixWorld(true);
    let lowest = Infinity;
    for (const side of SIDES) for (const p of sole) lowest = Math.min(lowest, spot.copy(p).setY(-rest['foot' + side].y).applyMatrix4(joints['foot' + side].matrixWorld).y);
    holder.position.y += (ground.y - lowest) * (1 - share.bike) + air * holder.scale.y;
    holder.updateMatrixWorld(true);
    // The barbell lies on the back.
    joints.bell.position.copy(holder.worldToLocal(joints.chest.localToWorld(bar.clone().sub(rest.chest))));
    joints.bell.updateMatrixWorld(true);
  };

  // ---- the plates beside the body
  const plates = [...root.querySelectorAll('[data-plate]')].map((el) => {
    const side = +el.dataset.side, [bone, along, ...off] = el.dataset.plate.split(' ');
    const point = (s) => {
      const a = rest[bone + s] ?? rest[bone], b = { arm: rest['fore' + s], fore: rest['hand' + s], leg: rest['shin' + s], shin: rest['foot' + s] }[bone];
      const p = b ? a.clone().lerp(b, +along) : a.clone().add(new Vector3(0, +along, 0));
      return p.add(new Vector3(...off.map(Number)));
    };
    return { el, side, points: rest[bone] ? [point('')] : [point('L'), point('R')] };
  });
  const flat = new Matrix4(), corner = new Vector3(), upright = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn * rad);
  const label = (show) => {
    const [w, h] = api.size;
    flat.compose(ground, upright, holder.scale);
    const middle = corner.set(0, 1, 0).applyMatrix4(flat).project(api.camera).x;
    for (const p of plates) {
      let best = null;
      for (const at_ of p.points) {
        corner.copy(at_).applyMatrix4(flat).project(api.camera);
        const x = (corner.x * 0.5 + 0.5) * w, y = (0.5 - corner.y * 0.5) * h;
        if (!best || (x - best.x) * p.side > 0) best = { x, y };
      }
      p.w ??= p.el.offsetWidth; p.h ??= p.el.offsetHeight;
      const gap = (0.40 + (p.side > 0 ? 0.42 * share.bike + 0.26 * share.strength : 0)) * size * api.scale, centre = (middle * 0.5 + 0.5) * w; // clear of handlebars and barbell
      const left = p.side < 0 ? Math.max(2, centre - gap - p.w) : Math.min(w - p.w - 2, centre + gap);
      p.el.style.transform = `translate(${left.toFixed(1)}px, ${(best.y - p.h / 2).toFixed(1)}px)`;
      p.el.style.setProperty('--lead', `${Math.max(0, p.side < 0 ? best.x - left - p.w : left - best.x).toFixed(1)}px`);
      p.el.style.opacity = show && (want === 'stand' || want === p.el.dataset.move) ? 1 : 0;
      p.el.classList.toggle('is-off', want !== 'stand');
    }
  };
  addEventListener('resize', () => plates.forEach((p) => { p.w = p.h = undefined; }));

  const ground = api.ground(...at);
  own.uLand.value = ground.y;
  if (!calm) {
    // It looks after the pointer, and shows what the sign under it is about.
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = root.getBoundingClientRect();
      lookTo = clamp((e.clientX - r.left - r.width / 2) / innerWidth, -0.6, 0.6) * 70;
    }, { passive: true });
    for (const el of document.querySelectorAll('[data-move]')) {
      const name = el.dataset.move;
      el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') move(name); });
      el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') move('stand'); });
      el.addEventListener('focus', () => { if (el.matches(':focus-visible')) move(name); });
      el.addEventListener('blur', () => move('stand'));
      if (el.matches('[data-plate]')) el.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') move(name, 5); });
    }
  }

  let filled = 0;
  api.each((open, now) => {
    dye();
    began ||= now;
    const dt = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    if (until && now > until) { want = 'stand'; until = 0; }
    for (const k of Object.keys(share)) share[k] = calm ? +(k === 'stand') : clamp(share[k] + Math.sign((k === want) - 0.5) * dt * 3.2);
    const total = Object.values(share).reduce((a, b) => a + b, 0) || 1;
    for (const k of Object.keys(share)) share[k] /= total;
    look += (lookTo - look) * Math.min(1, dt * 5);
    const up = clamp(open * 2.2 - 1.2);
    holder.scale.setScalar(size * (1 - (1 - up) ** 3) + 0.001);
    if (up >= 1) filled = calm ? 1 : clamp(filled + dt / 1.8);
    const flow = 1 - (1 - filled) ** 3;
    PARTS.forEach((p, i) => { own.uFill.value[i] = ((levels[p] ?? 0) / 100) * flow; });
    bones.forEach((b, i) => {
      const [part, much] = b.grows ?? ['', 0];
      own.uGrow.value[i] = part ? ((levels[part] ?? 0) / 100) * flow * much : 0;
    });
    pose((now - began) / 1000);
    bones.forEach((b, i) => own.uBones.value[i].multiplyMatrices(b.node.matrixWorld, b.back));
    label(up >= 1 ? 1 : 0);
  });
  root.athlete = { move, share };
};
