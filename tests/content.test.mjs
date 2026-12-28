import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const at = (path) => new URL(path, import.meta.url);
const read = (path) => JSON.parse(readFileSync(at(path), 'utf8'));

test('the shelf: ratings make sense and every bookmark leads to a published review', () => {
  for (const b of read('../src/data/shelf.json').books) {
    assert.ok(b.title && b.by, JSON.stringify(b));
    assert.ok(b.rating === null || (b.rating >= 1 && b.rating <= 5), b.title);
    if (!b.review) continue;
    const text = readFileSync(at(`../src/content/reviews/${b.review}.md`), 'utf8');
    assert.ok(!/^draft: true/m.test(text), b.review);
    assert.equal(Number(text.match(/^rating: (.+)$/m)[1]), b.rating, `${b.review} has the same rating on the shelf`);
  }
});

test('side quests are either done or open, and fit on the board', () => {
  const { done, open } = read('../src/data/side-quests.json');
  assert.equal(new Set([...done, ...open]).size, done.length + open.length);
  for (const q of open) {
    const lines = q.split(' ').reduce((all, word) => (all.at(-1) && all.at(-1).length + 1 + word.length > 17 ? [...all, word] : [...all.slice(0, -1), [all.at(-1), word].filter(Boolean).join(' ')]), ['']);
    assert.ok(lines.length <= 3 && lines.every((l) => l.length <= 17), `${q}: ${lines.join(' / ')}`);
  }
});

test('trip stories belong to a visited country, project links exist', () => {
  const codes = new Set(read('../src/data/countries-visited.json').visited.map((v) => v.code));
  for (const file of readdirSync(at('../src/content/trips'))) assert.ok(codes.has(readFileSync(at(`../src/content/trips/${file}`), 'utf8').match(/^country: (\w+)/m)[1]), file);
  for (const e of read('../src/data/background.json').columns.flatMap((c) => c.entries)) if (e.project) assert.ok(existsSync(at(`../src/content/projects/${e.project}.md`)), e.project);
});

test('no picture in the public repository carries camera data, which can hold the place', () => {
  const pictures = readdirSync(at('../src/assets'), { recursive: true }).filter((f) => /\.(jpe?g|png|webp|avif|tiff?)$/i.test(f));
  assert.ok(pictures.length > 0);
  for (const file of pictures) {
    const bytes = readFileSync(at(`../src/assets/${file.replaceAll('\\', '/')}`));
    for (const mark of ['Exif\0\0', 'eXIf', 'EXIF', 'http://ns.adobe.com/xap/', '<x:xmpmeta']) assert.ok(!bytes.includes(mark), `${file} still has camera data. Add it with: npm run add:painting, or remove the data first.`);
  }
});

test('a painting that is no longer a draft says what it shows', () => {
  for (const file of readdirSync(at('../src/content/paintings')).filter((f) => f.endsWith('.md'))) {
    const text = readFileSync(at(`../src/content/paintings/${file}`), 'utf8');
    if (!/^draft: true/m.test(text)) assert.ok(!/^alt: What the painting shows$/m.test(text), file);
  }
});
