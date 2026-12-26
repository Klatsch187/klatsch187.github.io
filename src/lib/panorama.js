/**
 * Draws the "summit panorama" on the About page: one mountain per trait, as
 * high as its score. Returns SVG path strings; runs at build time only.
 */
function randomiser(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

/** A jagged line from a to b (midpoint displacement). */
function ridge(a, b, rough, random, depth = 5) {
  if (depth === 0) return [b];
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + (random() - 0.5) * rough];
  return [...ridge(a, mid, rough * 0.52, random, depth - 1), ...ridge(mid, b, rough * 0.52, random, depth - 1)];
}
const path = (points) => 'M' + points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z';

export function panorama(traits, max, { width = 1240, height = 470, base = 400, top = 96 } = {}) {
  const random = randomiser(20260607);
  const slot = width / traits.length;
  const y = (value) => base - (value / max) * (base - top);

  const peaks = traits.map((t, i) => ({ ...t, x: slot * (i + 0.5) + (random() - 0.5) * slot * 0.22, y: y(t.value) }));
  const mountains = [];
  // Tallest first, so lower mountains stand in front and the flanks overlap.
  [...peaks].sort((a, b) => a.y - b.y).forEach((p, i) => {
    const half = slot * (0.62 + 0.62 * (p.value / max));
    const summit = [p.x, p.y];
    const shoulder = (side) => [p.x + side * half * (0.42 + random() * 0.14), p.y + (base - p.y) * (0.5 + random() * 0.12)];
    const [l, r] = [[p.x - half, base + 20], [p.x + half, base + 20]];
    const [sl, sr] = [shoulder(-1), shoulder(1)];
    const left = [l, ...ridge(l, sl, 24, random, 4), ...ridge(sl, summit, 30, random, 4)];
    const right = [summit, ...ridge(summit, sr, 30, random, 4), ...ridge(sr, r, 24, random, 4)];
    // The spur that parts the sunny side from the shaded one.
    const spur = [summit, ...ridge(summit, [p.x + slot * 0.12, base + 24], 0, random, 3).map(([x, yy], k, all) => [x + (k % 2 ? 1 : -1) * (5 + 9 * (k / all.length)) * (0.5 + random()), yy + (random() - 0.5) * 12])];
    const mountain = { light: path([...left, ...spur.slice(1)]), shade: path([...right, ...[...spur].reverse()]), snow: '', snowShade: '' };

    // Snow from the summit down to a ragged line.
    const line = p.y + (base - p.y) * 0.3;
    const cap = (side) => side.filter(([, yy]) => yy < line);
    const teeth = (from, to, n) => Array.from({ length: n + 1 }, (_, k) => [from + ((to - from) * k) / n, line + (k % 2 ? 16 : -7) + (random() - 0.5) * 9]);
    const capLeft = cap(left), capRight = cap(right), capSpur = cap(spur);
    if (capLeft.length > 1 && capRight.length > 1) {
      const edge = capSpur.at(-1)[0];
      mountain.snow = path([...capLeft, ...capSpur.slice(1), ...teeth(edge, capLeft[0][0], 4)]);
      mountain.snowShade = path([...capRight, ...teeth(capRight.at(-1)[0], edge, 4), ...[...capSpur].reverse()]);
    }
    mountains.push(mountain);
  });

  const hill = (level, wave, seed) => {
    const points = [[-10, height + 10]];
    for (let x = -10; x <= width + 40; x += 31) points.push([x, level + Math.sin(x * 0.0061 + seed) * wave + Math.sin(x * 0.0173 + seed * 2) * wave * 0.4]);
    return path([...points, [width + 40, height + 10]]);
  };
  const trees = Array.from({ length: 46 }, () => {
    const x = random() * width, yy = 424 + random() * 34, h = 15 + random() * 13;
    return { y: yy, d: path([[x, yy - h], [x + h * 0.3, yy], [x - h * 0.3, yy]]) };
  }).sort((a, b) => a.y - b.y).map((t) => t.d).join('');

  return { width, height, peaks, mountains, far: hill(262, 26, 1.2), near: hill(400, 9, 0.4), front: hill(430, 11, 2.7), trees };
}
