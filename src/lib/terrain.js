/**
 * The landscape on the homepage, as plain maths (no three.js, no DOM).
 *
 * What is real: the trail's ups and downs. Its height at every point is the
 * elevation the watch recorded at that kilometre of the run.
 * What is made up: the trail's shape from above (we don't publish GPS) and the
 * mountains around it.
 *
 * Shared by the 3D scene (src/scripts/landscape.js) and by the contour maps
 * behind the page headers (src/components/Contours.astro).
 */

export const SIZE = { x: 260, z: 340 }; // world units, centred on x = 0
export const Z_NEAR = 70; // the terrain runs from here to Z_NEAR - SIZE.z
export const LAKE = -2.2;
const UNITS_PER_METRE = 0.17;

// ---- small deterministic noise ---------------------------------------------
function hash(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function ridged(x, z, octaves) {
  let sum = 0, amp = 0.5, weight = 1;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(noise(x, z) * 2 - 1);
    n *= n * weight;
    weight = Math.min(1, n * 1.7);
    sum += n * amp;
    amp *= 0.5;
    const t = x * 1.62 + z * 1.18; // rotate between octaves so no grid shows
    z = z * 1.62 - x * 1.18 + 7.3;
    x = t + 3.1;
  }
  return sum;
}
const smoothstep = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a))); // also works with a > b
  return t * t * (3 - 2 * t);
};

// ---- the trail ---------------------------------------------------------------
/** Position along the trail, u in 0..1. Winds towards the mountains. */
function trailXZ(u) {
  const z = 34 - u * 190;
  const x =
    Math.sin(u * Math.PI * 7.1 + 0.4) * (13 + 7 * Math.sin(u * 5.2)) +
    Math.sin(u * Math.PI * 2.3) * 9;
  return [x, z];
}

/** Trail points with the recorded elevation. `trace` needs km and alt arrays. */
export function buildTrail(trace, points = 420) {
  const total = trace.km.at(-1);
  const firstAlt = trace.alt.find((a) => a !== null);
  const alts = [];
  let previous = firstAlt;
  for (const a of trace.alt) alts.push((previous = a ?? previous));
  const base = Math.min(...alts);

  // Arc length first, so equal steps along the trail are equal distances run.
  const fine = 2400;
  const xz = Array.from({ length: fine + 1 }, (_, i) => trailXZ(i / fine));
  const arc = [0];
  for (let i = 1; i <= fine; i++) {
    arc.push(arc[i - 1] + Math.hypot(xz[i][0] - xz[i - 1][0], xz[i][1] - xz[i - 1][1]));
  }

  const trail = [];
  let a = 0, s = 0;
  for (let i = 0; i < points; i++) {
    const f = i / (points - 1);
    while (a < fine - 1 && arc[a + 1] < f * arc[fine]) a++;
    const k = (f * arc[fine] - arc[a]) / (arc[a + 1] - arc[a]);
    const km = f * total;
    while (s < trace.km.length - 2 && trace.km[s + 1] < km) s++;
    const span = trace.km[s + 1] - trace.km[s] || 1;
    const w = Math.min(1, Math.max(0, (km - trace.km[s]) / span));
    const alt = alts[s] + (alts[s + 1] - alts[s]) * w;
    trail.push({
      x: xz[a][0] + (xz[a + 1][0] - xz[a][0]) * k,
      z: xz[a][1] + (xz[a + 1][1] - xz[a][1]) * k,
      y: (alt - base) * UNITS_PER_METRE,
      alt,
      km,
      index: s + w,
    });
  }
  return trail;
}

// ---- the ground --------------------------------------------------------------
/** Heights on a regular grid (nx × nz), plus the distance to the trail. */
export function buildGround(trail, nx, nz) {
  // The trail's influence is smooth, so it is solved on a coarse grid.
  const cx = 88, cz = 116;
  const coarseY = new Float32Array(cx * cz);
  const coarseD = new Float32Array(cx * cz);
  for (let j = 0; j < cz; j++) {
    for (let i = 0; i < cx; i++) {
      const x = (i / (cx - 1) - 0.5) * SIZE.x;
      const z = Z_NEAR - (j / (cz - 1)) * SIZE.z;
      let sum = 0, weights = 0, nearest = Infinity;
      for (const p of trail) {
        const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d2 < nearest) nearest = d2;
        const w = 1 / (d2 * d2 + 4);
        sum += p.y * w;
        weights += w;
      }
      coarseY[j * cx + i] = sum / weights;
      coarseD[j * cx + i] = Math.sqrt(nearest);
    }
  }
  const sample = (grid, gx, gz) => {
    const x = Math.min(cx - 1.001, Math.max(0, gx * (cx - 1)));
    const z = Math.min(cz - 1.001, Math.max(0, gz * (cz - 1)));
    const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, o = j * cx + i;
    return (grid[o] * (1 - u) + grid[o + 1] * u) * (1 - v) + (grid[o + cx] * (1 - u) + grid[o + cx + 1] * u) * v;
  };

  const height = new Float32Array(nx * nz);
  const distance = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const gx = i / (nx - 1), gz = j / (nz - 1);
      const x = (gx - 0.5) * SIZE.x, z = Z_NEAR - gz * SIZE.z;
      const d = sample(coarseD, gx, gz);
      const near = sample(coarseY, gx, gz);
      const wild = smoothstep(5, 62, d);
      const back = smoothstep(-105, -225, z); // the big peaks stand at the far end
      const relief = ridged(x * 0.0165 + 4.2, z * 0.0165 + 1.7, 6);
      const hills = noise(x * 0.06 + 9, z * 0.06 + 3) - 0.4;
      // Fall away towards the rim, so the model never ends in a cliff.
      const rim = smoothstep(0, 0.16, Math.min(gx, 1 - gx)) * smoothstep(1, 0.88, gz);
      let y = near + hills * 5 * smoothstep(3, 22, d) + relief * wild * (22 + 44 * back) * (0.25 + 0.75 * rim);
      y -= (1 - rim) * 10 * back;
      // A lake beside the start.
      const lake = Math.exp(-(((x - 46) / 30) ** 2) - ((z - 14) / 34) ** 2);
      y -= lake * 17 * smoothstep(5, 20, d);
      const o = j * nx + i;
      height[o] = y;
      distance[o] = d;
    }
  }
  return { height, distance, nx, nz };
}

/** Height at a world position, interpolated from a ground grid. */
export function heightAt(ground, x, z) {
  const { height, nx, nz } = ground;
  const gx = Math.min(nx - 1.001, Math.max(0, (x / SIZE.x + 0.5) * (nx - 1)));
  const gz = Math.min(nz - 1.001, Math.max(0, ((Z_NEAR - z) / SIZE.z) * (nz - 1)));
  const i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, o = j * nx + i;
  return (height[o] * (1 - u) + height[o + 1] * u) * (1 - v) + (height[o + nx] * (1 - u) + height[o + nx + 1] * u) * v;
}

/** 1 = in the sun, 0 = in the shadow of a mountain. Light comes from the north-west, as on Swiss maps. */
export function buildShade(ground, light) {
  const { height, nx, nz } = ground;
  const shade = new Float32Array(nx * nz);
  const stepX = SIZE.x / (nx - 1), stepZ = SIZE.z / (nz - 1);
  const len = Math.hypot(light.x, light.z);
  const dx = light.x / len, dz = light.z / len, rise = light.y / len;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const y = height[j * nx + i];
      let open = 1;
      for (let s = 2; s < 70; s += 1 + s * 0.09) {
        const gi = Math.round(i + (dx * s * 1.1) / stepX), gj = Math.round(j - (dz * s * 1.1) / stepZ);
        if (gi < 0 || gj < 0 || gi >= nx || gj >= nz) break;
        const clearance = (y + rise * s * 1.1 - height[gj * nx + gi]) / (s * 0.12 + 0.6);
        if (clearance < open) open = clearance;
        if (open <= 0) break;
      }
      shade[j * nx + i] = Math.max(0, open);
    }
  }
  return shade;
}
