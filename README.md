# klatsch187.github.io

My personal website, built around Swiss trail signs. The homepage is a 3D
landscape whose trail climbs and drops exactly like one of my runs, and every
country I have been to is cut out of its real mountains.

| Page | What it does |
| --- | --- |
| `/` | Opens as a contour map, tilts into a landscape, and a runner follows a real run as you scroll |
| `/training/` | Lake Thun as a terrain model, a finish time calculator, workouts you can replay, the climb so far |
| `/training/character/` | How fast I am and what I lift, compared with others of my age, on an athlete that fills up with colour |
| `/travel/` | A globe with a departure board, films, plus one page per visited country with its terrain in 3D |
| `/projects/` | Things I built |
| `/games/` | Reaction Time and Memory Match |
| `/reviews/` | Book reviews, the whole shelf, films and webtoons |
| `/paintings/` | The newest painting on an easel, the earlier ones in a mountain hut to walk into |
| `/about/` | Traits as a mountain range, studies and work, side quests, a timeline |
| `/credits/` | Terrain data, maps, fonts and code from others |

Static, built with [Astro](https://astro.build), three.js and D3, deployed to
GitHub Pages. No cookies, no tracking, no requests to other servers until somebody
presses play on a film.

## Working on it

Needs Node 22.12 or newer.

```bash
npm ci           # install exactly what the lockfile says
npm run dev      # http://localhost:4321
npm test         # training maths, imports, privacy, terrain, content, scores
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
| A story, photos or a film for a country | `src/content/trips/*.md` (copy `draft-example.md`) |
| Projects | `src/content/projects/*.md` (copy `draft-example.md`) |
| Reviews | `src/content/reviews/*.md` |
| Paintings | `npm run add:painting`, see [Paintings](#paintings) |
| The shelf, films, anime, webtoons | `src/data/shelf.json` |
| Studies and work | `src/data/background.json` |
| Side quests, done and open | `src/data/side-quests.json` |
| How I got here (Road to Thun) | `src/data/climb.json` |
| Other moments on the timeline | `src/data/timeline.json` |
| Traits in the mountain range | `src/data/traits.json` |
| Race, goal, pace assumptions | `src/data/ironman-config.json` |
| Workouts | run `npm run import:coros`, see below |
| Gym numbers | one line per change in `src/data/gym.json`, see [Character sheet](#character-sheet) |
| Who the levels are measured against | `src/data/field.json` and `src/data/strength.json`, see [Character sheet](#character-sheet) |
| Where I am now (FTP, plan, trainer rides) | nothing by hand, see [Numbers from Derny](#numbers-from-derny) |
| Games | `src/games/`, see [its README](src/games/README.md) |
| Texts on the homepage | `src/pages/index.astro` |
| Colours, type, spacing | the variables at the top of `src/styles/global.css` |

Every data file explains itself in its first field, `_README`. Markdown files
are checked at build time, so a typo fails with a clear message. Anything with
`draft: true` stays hidden.

The six reviews that came with the first version were samples and stay drafts.

### Countries

```json
{ "code": "PRT", "name": "Portugal", "visits": [{ "year": 2027, "what": "Lisbon", "when": "In May" }],
  "places": [{ "name": "Lisbon", "lat": 38.72, "lng": -9.14 }] }
```

Only `code` is required ([ISO 3166-1 alpha-3](https://en.wikipedia.org/wiki/ISO_3166-1_alpha-3)).
From this one entry come the globe, the country page, the sign with the
distance, and the line on the timeline. If you don't know the year, leave
`visits` empty and write a `note` instead.

The mountains follow by themselves: `npm run dev` and `npm run build` download
the heights for a new country, write one small file into `public/relief` and add
an entry to `src/data/relief.json`. Commit both, or every build fetches them
again. Offline the page shows the flat outline. `npm run make:relief -- PRT`
makes one country anew.

### Films

Put the address of a YouTube film into a story, unlisted ones and shorts work too:

```yaml
videos:
  - url: https://www.youtube.com/watch?v=...
    title: Entspannti Velotour
    length: "6:51"
    still: ../../assets/trips/amsterdam-brussels.jpg
```

Then run `npm run lock:films` **before you commit**. It replaces the address by a
locked one and needs no password. The build refuses a film that isn't locked.

Only `url` and `title` are needed. Without `still`, a picture from the film, the
outline of the country stands in. The film then also appears on the Trips page.
Nothing is loaded from YouTube before somebody presses play.

`npm run lock:films -- --new-password` sets or changes the password and locks every
film again. The password is stored nowhere, so remember it. The files in the
repository are public, and anybody can try passwords on them at home: take a few
words, not a short one.

What the lock does: the page and the repository no longer say where a film is.
What it doesn't: titles and still pictures stay visible, whoever has the password
can pass on the film's address, and on YouTube the film is as open as its own
setting. A public film can still be found there, so set it to unlisted. An address
that was ever committed in the open stays in the history: upload that film again.

### Paintings

```bash
npm run add:painting -- photo.jpg "Title of the painting"
```

This turns the photo upright, makes it smaller, removes everything the camera wrote
into it (the place, too) and starts a file in `src/content/paintings/`. Fill in what
the painting shows, remove `draft: true`, done. Crop the photo to the edge of the
painting first; the page never crops. A test fails if a picture with camera data
ends up in `src/assets`.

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
open `/dev/stills/` under `npm run dev` and save the files into
`public/images/`.

### What is published, and what is not

`workouts.json` contains date, distance, duration, heart rate, elevation, speed
and power. GPS positions and the time of day never leave the `.FIT` file: the
importer copies a fixed list of fields, and two tests fail if a location turns
up. One thing to know: somebody determined could try to match an elevation
profile against a map. If that bothers you, remove `alt` from `workoutTrace` in
`scripts/import-coros.mjs`; the homepage then needs another source of hills.

## Character sheet

A level is a place in a crowd: level 40 is ahead of 40 out of 100 people.

- **Swim, bike, run and the whole race** come from the newest workouts, with the
  sum of the race calculator, against everyone aged 18 to 24 who finished in
  Thun. `src/data/field.json` holds their times. For a new year, download the
  results named in `scripts/make-field.mjs` and run it.
- **The gym** is measured against gym goers aged 20 to 29, numbers in
  `src/data/strength.json`. My own are in `src/data/gym.json`: the last line of an
  exercise counts, and an exercise without a line isn't shown. A set of several
  repetitions is turned into the weight for one, two dumbbells count as one barbell,
  and for pull-ups only the extra weight counts. Nothing is measured against body
  weight, and it must not be: with it, weight could be worked out.
- **The party tricks** follow `src/data/side-quests.json`: a quest that moves to
  `done` gets its tick.

The athlete is made by `scripts/blender/athlete.py`.

## Numbers from Derny

[Derny](https://github.com/Klatsch187/Derny) saves every ride to a private repository. This takes the public part of it:

```bash
node scripts/derny.mjs ../training-log   # a checkout of that repository
```

It writes `src/data/derny.json`: FTP and its changes, hours and load per week, this
week of the plan, the newest ride with power and heart rate, and the finish time
Derny expects in Thun. While the file is empty, the block on the Road to Thun page
stays hidden.

The log also holds weight, resting heart rate, HRV, sleep and notes. The script
builds the file field by field, then checks every field against a list and writes
nothing if one is not on it. `tests/derny.test.mjs` tries to get private numbers
through. Names I typed in are replaced by the sport. The distance of a trainer ride
stays out because Derny calculates it from my weight, and the finish time is
rounded to 5 minutes for the same reason.

The watch sometimes counts pedal strokes instead of heartbeats. The log keeps that,
the website leaves it out and shows it in grey.

The finish time is calculated in `scripts/derny-race.mjs`, and `scripts/derny-heart.mjs`
finds heart rate that can't be right. Both are copies of the maths in Derny. If it
changes there, change it here.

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
- The runner, the castle, the camper, the hut and everything else that stands
  around was modelled in Blender, in code: `scripts/blender/props.py` builds it
  and writes `public/models/*.glb` (`pip install bpy`, then
  `python scripts/blender/props.py`). Colours sit on the corners of the faces,
  so there are no textures to load.

## How the terrain models work

- `src/scripts/relief.js` starts as a flat map, exactly on top of the drawing in
  the page, then lets the land rise and tilts the camera. Drag it, or use the
  arrow keys. It draws only when something changes; the figures around Lake Thun
  move for 20 seconds and rest until you touch them again.
- Heights are stretched, and every page says by how much. Switzerland lies next
  to a country at the same scale, unless it would be the bigger drawing.
- The mountain range on the About page comes from `src/data/traits.json`: peaks as
  high as the scores, valleys carved by simulated rain (`src/lib/massif.js`).
- Without WebGL the flat drawing stays, or a picture in the case of Lake Thun.

## How the gallery works

- The hut stands twice: small on the homepage trail, and in full on `/paintings/`. Both
  come from `src/scripts/hut.js`. "Into the hut" on the homepage sends the runner off the
  trail to its door, then the paintings page takes over and he walks in.
- `src/lib/gallery.js` decides where walls, windows and paintings go. The hut grows with
  the number of paintings. With a `size`, small ones stay smaller than large ones, but all
  of them hang larger than life.
- `src/scripts/gallery.js` lets the runner walk. The hut fills the window and has no buttons:
  a click on the floor or on a painting sends him there, a second click on the painting
  comes closer, both doors lead out, dragging looks around. With the keyboard it is the
  arrow keys, Enter and Escape. It draws only when something moves.
- `overview()` in `hut.js` is the first view of the hut. The homepage ends with it and hands
  over its last picture, so nothing jumps while the paintings page builds its own hut.
- Until there are two paintings the frames are empty. The earlier paintings also hang in a
  plain list below the hut, and that is all there is without WebGL.

## Deploying

Every push to `main` runs the tests, builds the site and publishes it
([`deploy.yml`](.github/workflows/deploy.yml)). One-time setup in the repository:
Settings → Pages → Source: GitHub Actions.

If the site ever moves to a project page such as `/blog/`, set `base` in
`astro.config.mjs`. Internal links go through `withBase()`, so nothing else
needs to change.

## Credits

Terrain from swisstopo and Terrain Tiles, code from [beUI](https://beui.dev),
shapes from Natural Earth: everything is listed in [THIRD_PARTY.md](THIRD_PARTY.md),
which is also the text of the `/credits/` page.
