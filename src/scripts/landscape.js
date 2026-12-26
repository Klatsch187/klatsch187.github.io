/**
 * The 3D landscape behind the homepage (three.js, loaded lazily).
 *
 * Painted like a Swiss relief map: light from the north-west, warm sunlit
 * faces, cool blue shadows, brown contour lines every 5 m and a heavier one
 * every 25 m, haze in the distance.
 *
 * It only draws when something changes (scroll, resize, theme), so it costs
 * nothing while you read.
 */
import {
  BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, ConeGeometry,
  BackSide, CylinderGeometry, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, OctahedronGeometry,
  PerspectiveCamera, PlaneGeometry, Raycaster, Scene, ShaderMaterial, SRGBColorSpace,
  TubeGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { SIZE, Z_NEAR, LAKE, buildGround, buildShade, buildTrail, heightAt, noise } from '../lib/terrain.js';

const LIGHT = new Vector3(-0.66, 0.5, -0.36).normalize();

const THEMES = {
  light: {
    haze: '#dfe9ee', sun: '#fff3d2', shadow: '#7f94bd', meadow: '#dfe6b4', forest: '#a9c68a',
    rock: '#d9d3c6', snow: '#ffffff', contour: '#9c6a3c', water: '#8fc3de', shore: '#4d94b8',
    tree: '#6f9a5c', done: '#d8232a', todo: '#ffffff', edge: '#3b3b36', contourStrength: 0.8, ambient: 0.5,
  },
  dark: {
    haze: '#16303f', sun: '#b9d2de', shadow: '#0c1c2b', meadow: '#39584f', forest: '#24473f',
    rock: '#50636c', snow: '#c4d6df', contour: '#a9c6cf', water: '#1b4a63', shore: '#5d9dbb',
    tree: '#4a7f6c', done: '#ff5a52', todo: '#e9eef0', edge: '#08131b', contourStrength: 0.42, ambient: 0.42,
  },
};

// uMap is 1 while the scene is seen from above as a map: no haze then.
const FOG = /* glsl */ `
  uniform vec3 uHaze; uniform float uMap;
  vec3 haze(vec3 c, float d) { return mix(c, uHaze, smoothstep(90.0, 330.0, d) * 0.96 * (1.0 - uMap)); }
`;

export function createLandscape(canvas, trace, stops, { theme = 'light' } = {}) {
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
  uniforms.uMap = { value: 0 };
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
    const i = Math.round((x / SIZE.x + 0.5) * (nx - 1)), j = Math.round(((Z_NEAR - z) / SIZE.z) * (nz - 1));
    if (ground.distance[j * nx + i] < 3.2) continue;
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
  const tube = (radius, fragment, offset) => {
    const mesh = new Mesh(new TubeGeometry(curve, 900, radius, 6), new ShaderMaterial({
      uniforms,
      vertexShader: `varying vec2 vUv; varying float vDepth;
        void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, ${offset}, 0.0), 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `${FOG} uniform vec3 uDone, uTodo, uEdge; uniform float uProgress; varying vec2 vUv; varying float vDepth;
        void main() { ${fragment} gl_FragColor = vec4(haze(c, vDepth), 1.0);
        #include <colorspace_fragment>
        }`,
    }));
    scene.add(mesh);
  };
  tube(0.4, 'vec3 c = uEdge;', '-0.02');
  tube(0.33, 'vec3 c = vUv.x < uProgress ? uDone : uTodo;', '0.1');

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
    const side = crossings(opposite) > crossings(-opposite) + 4 ? -opposite : opposite;
    const group = new Group();
    // Far enough out that neither post nor board covers the trail.
    let out = 2.2;
    const clear = (o) => points.every((t) => Math.abs(t.z - p.z) > 9 || Math.min(...[0, 1.5, 3, 4.4].map((b) => Math.hypot(t.x - (p.x + side * (o + b)), t.z - (p.z - 0.6)))) > 2);
    while (out < 9 && !clear(out)) out += 0.4;
    const gx = p.x + side * out;
    group.position.set(gx, heightAt(ground, gx, p.z), p.z - 0.6);
    const post = new Mesh(new CylinderGeometry(0.09, 0.09, 5, 8), pole);
    post.position.y = 2.5;
    const texture = drawSign(stop.label, side < 0);
    const board = new Mesh(new PlaneGeometry(4.4, 1.1), new MeshBasicMaterial({ map: texture, transparent: true, side: DoubleSide }));
    board.position.set(side * 2.05, 4.2, 0.12);
    group.add(post, board);
    scene.add(group);
    signs.push({ stop, texture, board, side });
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
  let progress = 0, shift = 0, map = 0, width = 1, heightPx = 1, queued = false, alive = true;

  function draw() {
    queued = false;
    if (!alive) return;
    const p = Math.min(1, Math.max(0, progress));
    curve.getPointAt(p, spot);
    smooth.getPoint(p, look);
    const portrait = width / heightPx < 0.8;
    // Start high above the valley, then come down to the trail.
    const intro = 1 - Math.min(1, p / 0.12);
    const ease = intro * intro * (3 - 2 * intro);
    const far = (portrait ? 42 : 34) + ease * 10;
    const up = 11 + ease * 7;
    const x = look.x * 0.55 + spot.x * 0.45;
    const y = look.y * 0.5 + spot.y * 0.5;
    eye.set(x * 0.9 + 3, y + up, spot.z + far);
    const floor = heightAt(ground, eye.x, eye.z) + 6;
    if (eye.y < floor) eye.y = floor;
    aim.set(x, y + 5.5 + ease * 3, spot.z - 26 - ease * 8);
    if (map > 0) {
      // Straight down, north at the top: the landscape as a map.
      below.set(x + 4, 0, spot.z - (portrait ? 62 : 58));
      above.set(below.x, portrait ? 205 : 190, below.z + 1.5);
      eye.lerp(above, map);
      aim.lerp(below, map);
    }
    uniforms.uMap.value = map;
    camera.position.copy(eye);
    camera.lookAt(aim);
    // Slide the picture so the trail stays clear of the text panel.
    const dx = portrait ? 0 : shift * width * 0.19;
    const dy = portrait ? heightPx * 0.2 : 0;
    camera.setViewOffset(width, heightPx, dx, dy, width, heightPx);
    here.position.set(spot.x, spot.y + 1.35, spot.z);
    uniforms.uProgress.value = p;
    renderer.render(scene, camera);
  }
  const invalidate = () => {
    if (!queued) { queued = true; requestAnimationFrame(draw); }
  };

  // A pixel budget keeps large and high-density screens smooth.
  let budget = small ? 1.6e6 : 4.2e6;
  function resize() {
    width = canvas.clientWidth || 1;
    heightPx = canvas.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(budget / (width * heightPx))));
    camera.aspect = width / heightPx;
    camera.fov = width / heightPx < 0.8 ? 46 : 38;
    camera.updateProjectionMatrix();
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
    const hit = ray.intersectObjects(signs.map((s) => s.board))[0];
    return hit ? signs.find((s) => s.board === hit.object).stop : null;
  }

  setTheme(theme);
  resize();
  // Signs are drawn on a canvas, so redraw them once the webfont is there.
  document.fonts?.load('700 74px Hind').then(() => {
    for (const s of signs) {
      s.board.material.map = drawSign(s.stop.label, s.side < 0);
      s.texture.dispose();
    }
    invalidate();
  }).catch(() => {});

  return {
    trail,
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
      const step = (now) => {
        if (!alive) return;
        start ||= now;
        // The first second shows how fast this graphics card is. Too slow: draw fewer pixels.
        if (++frames === 24 && (now - start) / 23 > 30) { budget *= 0.45; resize(); }
        const t = Math.min(1, Math.max(0, (now - start - hold) / ms));
        map = 1 - (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
        draw();
        if (t < 1) requestAnimationFrame(step);
      };
      draw();
      requestAnimationFrame(step);
    },
    destroy() { alive = false; renderer.dispose(); },
  };
}
