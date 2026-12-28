/** Splits an SVG path of straight lines into rings: "M1,2L3,4Z" → [[[1, 2], [3, 4]]]. */
export const ringsOf = (path) => path.split('M').slice(1).map((part) => part.replace('Z', '').split('L').map((p) => p.split(',').map(Number)));

/**
 * Finds room next to a shape for a second one (width x height) at the same
 * scale, so that both together still make a compact picture.
 * Returns the top left corner, or null if it would shrink the first too much.
 */
export function findRoom(path, [bx, by, bw, bh], [w, h], { gap = 12, cell = 7 } = {}) {
  const x0 = bx - w - 2 * gap, y0 = by - h - 2 * gap;
  const nx = Math.ceil((bw + 2 * (w + 2 * gap)) / cell) + 1, ny = Math.ceil((bh + 2 * (h + 2 * gap)) / cell) + 1;
  const taken = new Uint8Array(nx * ny);
  const rings = ringsOf(path);
  // The outline itself, then everything between its crossings, row by row.
  const cross = Array.from({ length: ny }, () => []);
  for (const ring of rings) {
    ring.forEach(([ax, ay], i) => {
      const [cx, cy] = ring[(i + 1) % ring.length], steps = Math.ceil(Math.hypot(cx - ax, cy - ay) / cell) + 1;
      for (let s = 0; s <= steps; s++) taken[Math.floor((ay + ((cy - ay) * s) / steps - y0) / cell) * nx + Math.floor((ax + ((cx - ax) * s) / steps - x0) / cell)] = 1;
      for (let j = 0; j < ny; j++) {
        const y = y0 + (j + 0.5) * cell;
        if (ay > y !== cy > y) cross[j].push(ax + ((y - ay) / (cy - ay)) * (cx - ax));
      }
    });
  }
  cross.forEach((xs, j) => {
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.floor((xs[k] - x0) / cell); i <= (xs[k + 1] - x0) / cell; i++) taken[j * nx + i] = 1;
  });
  // Sums of everything above and to the left make each test four look-ups.
  const sum = new Uint32Array((nx + 1) * (ny + 1));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) sum[(j + 1) * (nx + 1) + i + 1] = taken[j * nx + i] + sum[j * (nx + 1) + i + 1] + sum[(j + 1) * (nx + 1) + i] - sum[j * (nx + 1) + i];

  const size = (a, b) => Math.max(a / 1.35, b * 0.8); // the picture is wider than tall
  const cw = Math.ceil((w + 2 * gap) / cell), ch = Math.ceil((h + 2 * gap) / cell);
  let best = null;
  for (let j = 0; j + ch < ny; j++) {
    for (let i = 0; i + cw < nx; i++) {
      const at = (a, b) => sum[b * (nx + 1) + a];
      if (at(i + cw, j + ch) - at(i, j + ch) - at(i + cw, j) + at(i, j)) continue;
      const x = x0 + i * cell + gap, y = y0 + j * cell + gap;
      const total = size(Math.max(bx + bw, x + w) - Math.min(bx, x), Math.max(by + bh, y + h) - Math.min(by, y));
      // Of equal places, the one low and to the left.
      const cost = total / size(bw, bh) + (0.03 * (x - bx)) / bw - (0.05 * Math.min(bh, y + h - by)) / bh;
      if (!best || cost < best.cost) best = { x, y, cost, grown: total / size(bw, bh) };
    }
  }
  return best && best.grown < 1.32 ? { x: best.x, y: best.y } : null;
}
