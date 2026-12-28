/**
 * The athlete on the character sheet: public/models/athlete.bin, made by
 * scripts/blender/athlete.py. Zlib-compressed: the length of a JSON header, the
 * header, then one plane of bytes per value. Almost every value is stored as
 * the difference to the point before, which packs a body into 200 KB.
 */
const unzig = (z) => (z & 1 ? -((z + 1) >> 1) : z >> 1);

/** bytes → { position, normal, bone, weight, grow, shade, part, stuff, index, bones, reach } */
export function decodeFigure(bytes) {
  const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + size)));
  const n = head.points;
  let at = 4 + size;
  const plane = (length = n) => bytes.subarray(at, (at += length));
  const wide = (to, k, scale, low) => {
    const lo = plane(), hi = plane();
    for (let i = 0, v = 0; i < n; i++) { v += unzig(lo[i] | (hi[i] << 8)); to[i * 3 + k] = v * scale + low; }
  };
  /** One byte per point; `signed` for -128 to 127. */
  const small = (signed = false) => {
    const from = plane(), out = signed ? new Int8Array(n) : new Uint8Array(n);
    for (let i = 0, v = 0; i < n; i++) { v = (v + from[i]) & 255; out[i] = v; }
    return out;
  };

  const position = new Float32Array(n * 3), normal = new Float32Array(n * 3), grow = new Float32Array(n * 3);
  for (let k = 0; k < 3; k++) wide(position, k, head.step, head.low[k]);
  // A direction folded onto a square.
  const u = small(true), v = small(true);
  for (let i = 0; i < n; i++) {
    let x = u[i] / 127, y = v[i] / 127;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
    const length = Math.hypot(x, y, z);
    normal.set([x / length, y / length, z / length], i * 3);
  }
  // Up to three bones move a point. The first weight is what the others leave over.
  const bone = new Uint8Array(n * 3), weight = new Uint8Array(n * 3);
  for (let k = 0; k < 3; k++) small().forEach((b, i) => { bone[i * 3 + k] = b; });
  for (const k of [1, 2]) small().forEach((w, i) => { weight[i * 3 + k] = w; });
  for (let i = 0; i < n; i++) weight[i * 3] = 255 - weight[i * 3 + 1] - weight[i * 3 + 2];
  for (let k = 0; k < 3; k++) small(true).forEach((g, i) => { grow[i * 3 + k] = g * head.grow; });
  const shade = small(), paint = small();
  const index = new Uint16Array(head.corners), lo = plane(head.corners), hi = plane(head.corners);
  for (let i = 0, next = 0; i < head.corners; i++) {
    const back = lo[i] | (hi[i] << 8);
    index[i] = next - back;
    if (!back) next++;
  }
  if (at !== bytes.length) throw new Error(`Expected ${at} bytes for the athlete, got ${bytes.length}.`);
  return {
    position, normal, bone, weight, grow, shade, index, reach: head.reach,
    part: paint.map((p) => p & 7), stuff: paint.map((p) => p >> 3),
    bones: head.bones.map(([name, parent, ...place]) => ({ name, parent, at: place })),
  };
}
