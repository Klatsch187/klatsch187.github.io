// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readdirSync, readFileSync } from 'node:fs';

// ---------------------------------------------------------------------------
// GitHub Pages configuration
// ---------------------------------------------------------------------------
// This repo is `klatsch187.github.io` -> a USER page, served from the root.
// So:  site = https://klatsch187.github.io   and   base = '/'
//
// BASE-PATH GOTCHA (read this if you reuse this repo):
//   * USER/ORG page  (repo named `<user>.github.io`)  -> base: '/'
//   * PROJECT page   (any other repo name, e.g. `blog`) -> base: '/blog/'
//
// If you switch to a project page, set `base: '/<repo-name>/'` below. All
// internal links/assets in this project go through `withBase()`
// (see src/lib/paths.js), so changing this one value is all you need.
// ---------------------------------------------------------------------------
// The reviews page only joins the sitemap once a review is published.
const reviewsDir = new URL('./src/content/reviews/', import.meta.url);
const hasReviews = readdirSync(reviewsDir)
  .filter((file) => file.endsWith('.md'))
  .some((file) => !/^draft:\s*true\s*$/m.test(readFileSync(new URL(file, reviewsDir), 'utf8')));

export default defineConfig({
  site: 'https://klatsch187.github.io',
  base: '/',
  // Keep whitespace between inline elements when upgrading from Astro 5.
  compressHTML: true,
  integrations: [sitemap({ filter: (page) => hasReviews || !page.endsWith('/reviews/') })],
  // Pretty URLs: /games/  instead of /games.html
  trailingSlash: 'ignore',
  build: {
    // Emit `about/index.html` style files so routes work without a server.
    format: 'directory',
  },
});
