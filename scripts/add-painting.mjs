/**
 * npm run add:painting -- photo.jpg "Title of the painting"
 *
 * Copies a photo of a painting into the site, upright, at most 2400 pixels long
 * and without camera data (phones write the place into every photo), and starts
 * the text file for it as a draft.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const [photo, title] = process.argv.slice(2);
if (!photo || !title) {
  console.error('Usage: npm run add:painting -- photo.jpg "Title of the painting"');
  process.exit(1);
}
const slug = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const at = (path) => fileURLToPath(new URL(`../src/${path}`, import.meta.url));
const image = at(`assets/paintings/${slug}.jpg`), text = at(`content/paintings/${slug}.md`);
if (!slug || existsSync(image) || existsSync(text)) {
  console.error(slug ? `There is already a painting called ${slug}.` : 'The title needs a letter or a number.');
  process.exit(1);
}

// sharp leaves out all metadata unless told otherwise, and converts the colours to sRGB.
await sharp(photo).rotate().resize(2400, 2400, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 90 }).toFile(image);
const today = new Date().toISOString().slice(0, 10);
writeFileSync(text, `---
title: ${JSON.stringify(title)}
date: ${today}
image: ../../assets/paintings/${slug}.jpg
alt: What the painting shows
# Both optional, the size is width and height in centimetres:
# medium: Acrylic on canvas
# size: [40, 50]
draft: true
---
`);
console.log(`Now fill in src/content/paintings/${slug}.md and remove "draft: true".`);
