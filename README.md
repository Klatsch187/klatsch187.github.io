# klatsch187.github.io

My personal website, built around Swiss trail signs. The homepage is a 3D
landscape whose trail climbs and drops exactly like one of my runs.

| Page | What it does |
| --- | --- |
| `/` | Opens as a contour map, tilts into a landscape, and follows a real run as you scroll |
| `/training/` | Countdown to IRONMAN Switzerland, a finish time calculator, workouts you can replay |
| `/travel/` | A globe with a departure board, plus one page per visited country |
| `/projects/` | Things I built |
| `/games/` | Reaction Time and Memory Match |
| `/about/` | Facts, traits as a mountain panorama, and a timeline |
| `/reviews/` | Joins the navigation as soon as one review is published |

Static, built with [Astro](https://astro.build), three.js and D3, deployed to
GitHub Pages. No cookies, no tracking, no requests to other servers.

## Working on it

Needs Node 22.12 or newer.

```bash
npm ci           # install exactly what the lockfile says
npm run dev      # http://localhost:4321
npm test         # training maths, imports, privacy, terrain, scores
npm run build    # production build into dist/
npm run preview  # look at the production build
```

On Windows PowerShell, use `npm.cmd` if the execution policy blocks `npm.ps1`.

With `npm run dev` some pages show dashed notes about what you could add. They
never reach the published site.

## Where to change what

| I want to change | File |
| --- | --- |
| Name, one-liners, facts, links, the quote | `src/data/profile.json` |
| Countries, trips, dots on the globe | `src/data/countries-visited.json` |
| A story and photos for a country | `src/content/trips/*.md` (copy `draft-example.md`) |
| Projects | `src/content/projects/*.md` (copy `draft-example.md`) |
| Reviews | `src/content/reviews/*.md` |
| Other moments on the timeline | `src/data/timeline.json` |
| Traits in the panorama | `src/data/traits.json` |
| Race, goal, pace assumptions | `src/data/ironman-config.json` |
| Workouts | run `npm run import:coros`, see below |
| Games | `src/games/`, see [its README](src/games/README.md) |
| Texts on the homepage | `src/pages/index.astro` |
| Colours, type, spacing | the variables at the top of `src/styles/global.css` |

Every data file explains itself in its first field, `_README`. Markdown files
are checked at build time, so a typo fails with a clear message. Anything with
`draft: true` stays hidden.

The six reviews that came with the first version were samples. They are drafts
now; rewrite one, remove `draft: true`, and the page returns.

### Countries

```json
{ "code": "PRT", "name": "Portugal", "visits": [{ "year": 2027, "what": "Lisbon" }],
  "places": [{ "name": "Lisbon", "lat": 38.72, "lng": -9.14 }] }
```

Only `code` is required ([ISO 3166-1 alpha-3](https://en.wikipedia.org/wiki/ISO_3166-1_alpha-3)).
From this one entry come the globe, the country page, the sign with the
distance, and the line on the timeline.

## Workouts from a COROS watch

1. Export activities as `.FIT`: [COROS Training Hub](https://t.coros.com) →
   Activity List → Export Data, or in the app an activity → ⋯ → Export Data.
2. Put the files into `coros-exports/`. That folder is ignored by Git.
3. Run `npm run import:coros`.
4. Commit the changed files in `src/data/`.

The import writes two files:

- `ironman-training.json`: hours and distance per week for the last
  `lookbackWeeks` weeks.
- `workouts.json`: replayable workouts. New ones are added, old ones stay.

The calculator starts from the newest swim, ride and run. The homepage uses the
longest run with elevation. If that run changes, refresh the still pictures:
open `/dev/stills/` under `npm run dev` and save the three files into
`public/images/`.

### What is published, and what is not

`workouts.json` contains date, distance, duration, heart rate, elevation, speed
and power. GPS positions and the time of day never leave the `.FIT` file: the
importer copies a fixed list of fields, and two tests fail if a location turns
up. One thing to know: somebody determined could try to match an elevation
profile against a map. If that bothers you, remove `alt` from `workoutTrace` in
`scripts/import-coros.mjs`; the homepage then needs another source of hills.

## How the homepage works

- `src/lib/terrain.js` turns the run into a trail and builds hills around it.
  The heights along the trail are real; its bends and the mountains are made up.
- `src/scripts/landscape.js` draws it with three.js, shaded like a Swiss relief
  map with contour lines every 5 m. It only draws when something moves, limits
  the number of pixels, and draws fewer on slow graphics cards.
- `src/components/Landscape.astro` connects scrolling, the 3D scene and the bar
  with kilometre, altitude and heart rate.
- Without WebGL or JavaScript a still picture takes its place. With "reduce
  motion" switched on, the view cuts from stop to stop instead of gliding.
- The contour maps behind the page headers are cut from the same terrain at
  build time. The clouds come from `npm run make:clouds`.

## Deploying

Every push to `main` runs the tests, builds the site and publishes it
([`deploy.yml`](.github/workflows/deploy.yml)). One-time setup in the repository:
Settings → Pages → Source: GitHub Actions.

If the site ever moves to a project page such as `/blog/`, set `base` in
`astro.config.mjs`. Internal links go through `withBase()`, so nothing else
needs to change.

## Credits

The split-flap board, the rolling digits and the confetti are adapted from
[beUI](https://beui.dev), MIT License, see [THIRD_PARTY.md](THIRD_PARTY.md).
Font: [Hind](https://github.com/itfoundry/hind), SIL Open Font License. Country
shapes: [world-atlas](https://github.com/topojson/world-atlas) from Natural
Earth. Country facts: [world-countries](https://github.com/mledoze/countries).
