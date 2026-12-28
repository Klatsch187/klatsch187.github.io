import test from 'node:test';
import assert from 'node:assert/strict';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { HEIGHT, hang } from '../src/lib/gallery.js';
import { doorGeometry, hutGeometry } from '../src/scripts/hut.js';

test('in the 3D gallery every painting fits on its wall, clear of window, door and visitor', () => {
  const formats = [{ ratio: 1.4 }, { ratio: 0.7, size: [30, 42] }, { ratio: 1, size: [10, 10] }, { ratio: 2.4, size: [240, 100] }, { ratio: 0.4, size: [60, 150] }];
  for (let n = 1; n <= 30; n++) {
    const { width, depth, rise, front, back: { door, window }, places } = hang(Array.from({ length: n }, (_, i) => formats[i % formats.length]));
    assert.equal(places.filter(Boolean).length, n);
    assert.ok(door.x + door.w / 2 < width / 2 && window.peak < HEIGHT + 2.5);
    // The front: windows with shutters on both sides of the door, and one below the ridge.
    const row = [...front.windows, front.door].sort((a, b) => a.x - b.x);
    assert.ok(row.length >= 3 && row.at(-1).x + 1.3 < width / 2, `${n}: front windows inside the wall`);
    for (let i = 1; i < row.length; i++) assert.ok(row[i].x - row[i - 1].x > (row[i].w + row[i - 1].w) / 2 + 0.75, `${n}: room for the shutters`);
    assert.ok(front.attic.top < HEIGHT + rise * (1 - front.attic.w / width) - 0.2, `${n}: the small window stays below the roof`);
    for (const p of places) {
      const long = p.wall === 'back' ? width : depth;
      assert.ok(p.u - p.w / 2 > 1.1 && p.u + p.w / 2 < long - 1.1, `${n}: inside the wall`);
      assert.ok(p.y - p.h / 2 - 0.35 - 0.19 > 0.2 && p.y + p.h / 2 + 0.4 < HEIGHT, `${n}: room for the label below and the lamp above`);
      assert.ok(Math.abs(p.stand[0]) < width / 2 && Math.abs(p.stand[1]) < depth / 2, `${n}: a place to stand`);
      if (p.wall === 'back') for (const o of [{ x: 0, w: window.w }, door]) assert.ok(Math.abs(p.x - o.x) - (p.w + o.w) / 2 > 1.1, `${n}: beside window and door`);
      for (const q of places) if (q !== p && q.wall === p.wall) assert.ok(Math.abs(p.u - q.u) - (p.w + q.w) / 2 > 1.4, `${n}: not on top of each other`);
    }
  }
});

test('the hut is closed all around: its faces are sound and reach every corner', () => {
  const plan = hang([]), geometry = hutGeometry(plan, { closed: true });
  for (const g of [geometry, doorGeometry(plan.front.door)]) for (const name of ['position', 'color']) assert.ok(g.attributes[name].array.every(Number.isFinite), name);
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  assert.ok(max.x > plan.width / 2 && min.x < -plan.width / 2 && max.z > plan.depth / 2 && min.z < -plan.depth / 2 && max.y > HEIGHT + plan.rise);
  // Somebody who looks at the front from outside meets a wall, a pane or the door everywhere.
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide })), ray = new Raycaster();
  for (let x = -plan.width / 2; x <= plan.width / 2; x += 0.35) for (let y = 0.1; y < HEIGHT; y += 0.35) {
    ray.set(new Vector3(x + 0.013, y + 0.007, 20), new Vector3(0, 0, -1));
    const [hit] = ray.intersectObject(mesh);
    assert.ok(hit && hit.point.z > plan.depth / 2 - 0.1, `a hole at ${x.toFixed(1)}, ${y.toFixed(1)}`);
  }
});
