# klatsch187.github.io

My personal website — a short Field Notes homepage with separate destinations,
all static and deployed to GitHub Pages:

1. **Home** (`/`) — a visual introduction and one tile per interest.
2. **Travel** (`/travel/`) — a D3 visited-countries map and accessible country list.
3. **Training** (`/training/`) — COROS workouts and an Ironman finish-time projection.
4. **About** (`/about/`) — quick facts, social links, traits radar, and life timeline.
5. **Games** (`/games/`) — reaction-time and memory-match games.
6. **Reviews** (`/reviews/`) — filterable, sortable, searchable Markdown reviews.

Built with **[Astro](https://astro.build)** + **D3** + **Chart.js**. Astro was
chosen because the content is mixed (pages + Markdown + interactive charts) with
small "islands" of JS — it ships zero JavaScript by default and only hydrates
the interactive bits, which keeps the site fast. Reviews use Astro **content
collections** (schema-validated Markdown), and games are **lazy-loaded** via
Vite's `import.meta.glob`.

> The site mixes personal data with sample content. Six published
> reviews, and parts of the timeline still need an editorial pass. The country
> list and committed COROS export already contain personal data; do not replace
> them with demos. See [PROJECT_REVIEW.md](PROJECT_REVIEW.md) for the prioritized
> improvement plan and the maintenance fixes.

---

## Local development

Requires Node **22.12+** (see `.nvmrc`) and npm 9.6.5+. Uses Astro 7.

```bash
npm ci           # install the exact locked dependencies
npm run dev      # start dev server at http://localhost:4321
npm test         # regression checks for training math, imports, and scores
npm run build    # production build into dist/
npm run preview  # preview the production build locally
```

On Windows PowerShell, use `npm.cmd` if execution policy blocks `npm.ps1`.
Pull requests run tests and a production build; deployment also runs both checks.

---

## Project structure

```
src/
├── components/          # reusable UI (Nav, Hero, cards, ThemeToggle…)
│   └── charts/          # one component per visualization
├── content/
│   └── reviews/         # ← reviews live here, one .md per review
├── content.config.ts    # review front-matter schema (validated at build)
├── data/                # ← editable data files (your numbers go here)
│   ├── profile.json         hero intro + scroll statement + quick facts
│   ├── countries-visited.json   visited countries (ISO alpha-3)
│   ├── traits.json          radar chart axes
│   ├── ironman-config.json  race date + targets (you edit this)
│   ├── ironman-training.json Ironman data (imported from COROS/placeholder)
│   └── timeline.json        life events
├── games/               # ← games hub
│   ├── manifest.js          the games registry (one entry per game)
│   ├── loader.js            lazy module loader (don't edit)
│   ├── README.md            "how to add a game" guide
│   ├── reaction-time/       a self-contained game (game.js + game.css)
│   └── memory-match/        another one (same pattern)
├── layouts/BaseLayout.astro
├── lib/                 # small helpers (paths, chart theming)
├── pages/               # routes: /, /about/, /travel/, /training/, /games/, /reviews/
└── styles/global.css    # ← design system: all CSS variables live here
```

---

## How to edit the content

### Re-theme the site (colors, spacing, fonts)

The site uses the **"Field Notes"** design system — a serif display face
(Newsreader) over a grotesque (Inter), a paper-and-ink palette with one vermilion
ink accent, hairline rules, sharp corners and minimal shadows. The light background
is sampled from the original concept (#f5f2ea), with a subtle paper texture. All design tokens
are CSS variables at the top of [`src/styles/global.css`](src/styles/global.css):
edit `--color-accent`, `--space-*`, `--font-serif`/`--font-sans`, `--radius*`,
etc. Light and dark palettes are defined in `:root` and `:root[data-theme='dark']`.
Change them in one place; the whole site (and the charts) follow. The two fonts
are **self-hosted** via `@fontsource-variable` packages, imported at the top of
`global.css` (no requests to Google Fonts) — swap those imports and the
`--font-*` variables to change typefaces.

The homepage pairs a large editorial headline with a 3D still life and three
interest links. The statistic strip is informational; the tiles lead to separate
Travel, Training, and Games pages. Charts are only loaded on their own pages. Edit the headline and intro in `src/data/profile.json`; edit
the interest copy in `src/components/InterestIndex.astro`. Quick facts and
social links appear further down the About page.

Artwork lives in `src/assets/field-notes/`. The corrected dice use valid 1–2–3
faces, and the cycling tile is a real licensed racing-bike photograph by Markus Spiske.
Sources, licenses, image-edit prompts, and generation mode are documented in
[ASSETS.md](src/assets/field-notes/ASSETS.md).
Astro produces responsive WebP variants, prioritizes the hero, and lazy-loads
the three tiles. The 3D look is rendered artwork with no WebGL runtime.

### Motion & scroll effects

The Home and About pages have a light **scroll-motion layer** — no framework, no
dependencies. It's a few effects: a staggered **hero entrance**, **sections
that reveal** as they scroll into view, and a featured line whose color **fills
as you scroll** through it.

How it's wired:

- All of it is **gated behind a `.scroll-fx` class** that an inline script in
  [`src/layouts/BaseLayout.astro`](src/layouts/BaseLayout.astro) adds to `<html>`
  **only when JS runs and `prefers-reduced-motion` is _not_ set**. So with no
  JS, or with reduced motion, every element renders in its final, fully-visible
  state — nothing is hidden. A second tiny inline script is one shared
  `IntersectionObserver` that toggles `.is-visible`.
- The CSS lives in one **"MOTION / SCROLL FX"** block at the bottom of
  [`src/styles/global.css`](src/styles/global.css). Effects use `currentColor`
  and the existing `--color-*` tokens, so they follow light/dark themes for free.
- One small component: [`src/components/ScrollText.astro`](src/components/ScrollText.astro)
  (the scroll-synced fill, fed by `profile.statement`). Section headings get a
  static editorial accent rule from `.section__head h2::after` in `global.css`.

Tuning / disabling:

- **Disable everything**: remove the `.scroll-fx` gate script in `BaseLayout`
  (the page keeps working, just static).
- **Reveal more/less**: add or remove the `reveal` class on an element; stagger
  with `style="--reveal-i: N"`.
- The scroll-synced fill needs the modern `animation-timeline: view()`; older
  browsers just show solid text.

### Add a visited country (world map)

Append to [`src/data/countries-visited.json`](src/data/countries-visited.json).
`code` must be the **ISO 3166-1 alpha-3** code; the rest is optional:

```json
{ "code": "PRT", "name": "Portugal", "year": 2024, "note": "Lisbon" }
```

(Find codes: <https://en.wikipedia.org/wiki/ISO_3166-1_alpha-3>.) An unknown
code shows a warning on the page instead of silently failing.

### Edit traits (radar), timeline

- **Traits** — [`src/data/traits.json`](src/data/traits.json): each axis is
  `{ "trait": "Curiosity", "value": 9 }`, scored 0–`max`.
- **Timeline** — [`src/data/timeline.json`](src/data/timeline.json): events of
  `{ year, title, description?, icon? }`.

Each file starts with a `_README` field documenting its schema.

### Ironman training (COROS)

The Ironman panel projects your **finish time** from training paces and shows how
close it is to a **sub-12:00** goal (gauge + per-week journey line + race-anatomy
bar), with weekly volume and heart rate as auxiliary detail. It reads
**[`src/data/ironman-training.json`](src/data/ironman-training.json)** (per-week
`hours` **and** `distanceKm` per discipline). New imports also include `paceHours`
to exclude time-only workouts from pace estimates while retaining their volume.
Settings come directly from `ironman-config.json`, so editing the goal or race
date no longer requires another import. The panel labels the import date and
flags old workouts. Two
things produce that file, both writing the **same shape**:

| | command | what it does |
| --- | --- | --- |
| Placeholder | `npm run gen:ironman` | realistic fake data so the chart looks good now |
| Real data | `npm run import:coros` | parses your exported COROS `.FIT` files |

#### The projection model

It's a transparent **heuristic** (in [`src/lib/ironman.js`](src/lib/ironman.js)),
not physiology: for each discipline it divides training distance by moving time
over the recent window, converts it to a *race* pace via `paceFactors`,
adds transitions, and sums the legs. Tune it all in
**[`src/data/ironman-config.json`](src/data/ironman-config.json)**:

- `goalFinish` — the target line (default `12:00:00`).
- `raceDistanceKm` — leg distances (default = full Ironman 140.6).
- `model.paceFactors` — race pace ÷ training pace per sport. `run: 1.15` models
  the off-the-bike fade; bump it up if your marathon fades more. `bike`/`swim`
  default to `1.0`.
- `model.transitionMinutes` — T1 + T2 combined.
- `model.paceWindowWeeks` — how many recent weeks define your "current" pace.
- `race.date` drives the countdown; `peakWeeklyHours`/`maxHr` feed the auxiliary
  volume/load charts; `lookbackWeeks` bounds the COROS import window.

Calibrate `paceFactors` once real data flows — they're the main lever on the
projected time.

#### Importing your COROS data

The importer reads exported COROS `.FIT` files locally without an API key.
Raw activity files stay in the gitignored export folder; only weekly aggregates
are committed to the public site.

1. **Export from COROS.** Easiest in bulk: open
   [COROS Training Hub](https://t.coros.com) on a desktop → **Activity List** →
   **Export Data** → choose **`.FIT`** → the files are emailed to you. (Or one at a
   time: COROS app → an activity → **⋯** → **Export Data** → **`.FIT`**.)
2. **Drop the files into `coros-exports/`** at the repo root (create the folder).
   It's gitignored, so the raw `.fit` files are never committed.
3. **Run `npm run import:coros`.** It parses every `.fit` in that folder, buckets the
   swim/bike/run sessions into weeks, and rewrites
   [`src/data/ironman-training.json`](src/data/ironman-training.json) with
   `source: "coros"`. The lookback window is `lookbackWeeks` from the config; other
   sports (walks, hikes, strength) are ignored. Week boundaries use UTC Mondays
   consistently on every machine. Repeated exports of the same session are
   deduplicated by sport, start time, duration, and distance. Invalid and future
   sessions are skipped.
4. **Commit the regenerated JSON** and push — the deploy reads that file directly,
   so there are no secrets and no CI changes to make.

Point it at a different folder with `npm run import:coros -- ./some/dir` or the
`COROS_DIR` environment variable.

**Nothing imported yet? Nothing breaks** — if `coros-exports/` is missing or empty,
the script is a no-op and keeps the committed data. It also preserves the last
successful import when all files are invalid or outside the lookback window.
Unexpected configuration or write failures exit with an error. A placeholder
note is shown only when the data source is actually marked `placeholder`.

### Add a game

See [`src/games/README.md`](src/games/README.md). In short: drop a
`src/games/<id>/game.js` (exporting `mount(root)`), add one entry to
[`src/games/manifest.js`](src/games/manifest.js), and add a thumbnail in
`public/images/games/`. No other wiring needed — it's discovered automatically.

### Add a review

Create a Markdown file in [`src/content/reviews/`](src/content/reviews/):

```markdown
---
title: The Thing I'm Reviewing
category: Food          # reuse existing categories to keep the filter tidy
rating: 4.5             # 0–5, halves allowed
date: 2026-03-01
tags: [cozy, cheap]
image: /images/reviews/my-image.svg   # optional, in public/images/reviews/
summary: One-line hook.               # optional
draft: false            # true = hidden from the list
---

Your review text here.
```

Front-matter is validated by [`src/content.config.ts`](src/content.config.ts),
so a bad value (e.g. `rating: 9`) fails the build with a clear error.
Filtering, sorting, and search update automatically.

---

## Deploying to GitHub Pages

This repo is **`klatsch187.github.io`** — a **user page**, so it's served from
the domain root and `base` is `/`.

Deployment is automated by
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): every push to
`main` builds the site and publishes it. **One-time setup:**

> Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**

Then push to `main` and the Actions tab shows the deploy. Your site lands at
<https://klatsch187.github.io>.

### ⚠️ Base-path gotcha (read if you fork/reuse this)

GitHub Pages serves user/org pages and project pages from different paths:

| Repo name                 | Page type | URL                              | `base` |
| ------------------------- | --------- | -------------------------------- | ------ |
| `<user>.github.io`        | user/org  | `https://<user>.github.io/`      | `/`    |
| anything else, e.g. `blog`| project   | `https://<user>.github.io/blog/` | `/blog/` |

If you turn this into a **project page**, set `base: '/<repo>/'` (and `site`)
in [`astro.config.mjs`](astro.config.mjs). Every internal link/asset in this
project already goes through `withBase()`
([`src/lib/paths.js`](src/lib/paths.js)), so that one change is all that's
needed — no broken links or images.

### Alternative: deploy from a branch

If you'd rather not use Actions, run `npm run build` and serve `dist/`. The
simplest path is to keep the Actions workflow; the "deploy from a branch"
option can't run the Astro build for you, so you'd have to commit `dist/`
manually, which isn't recommended.

---

## Accessibility & performance notes

- Semantic landmarks (`header`/`nav`/`main`/`footer`), a skip link, visible
  focus styles, and `prefers-reduced-motion` support.
- Charts have text alternatives / summaries; the timeline is a plain `<ol>`.
- Zero JS on pages that don't need it; charts and games are code-split and
  loaded only where used. The heavy `world-countries` lookup runs at build
  time and never ships to the browser.
