/**
 * Imports COROS workout exports (.FIT files) and writes
 * src/data/ironman-training.json.
 *
 * Runs at BUILD/EDIT TIME (locally) — never in the browser. COROS lets you
 * export your activities for free as .FIT files:
 *   • COROS Training Hub (desktop) → Activity List → Export Data → .FIT, or
 *   • COROS app → an activity → ⋯ → Export Data → .FIT.
 * Drop the files into `coros-exports/` (gitignored) and run this. Output shape
 * is IDENTICAL to scripts/generate-ironman.mjs, so the chart needs no changes.
 *
 * Source dir: `coros-exports/` by default; override with the COROS_DIR env var
 * or a path argument (`npm run import:coros -- ./some/dir`).
 *
 * Graceful degradation: if the dir is missing/empty or nothing parses, this is
 * a NO-OP (exit 0) and the committed data is kept, so the build never breaks.
 *
 * Run: `npm run import:coros`
 */
import { readFileSync, writeFileSync, renameSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import FitParserPkg from 'fit-file-parser';
import { mondayOf, isoDate as iso } from '../src/lib/training-dates.js';

const FitParser = FitParserPkg.default || FitParserPkg;

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, '..');
const dataDir = join(repoRoot, 'src', 'data');
const outPath = join(dataDir, 'ironman-training.json');
const workoutsPath = join(dataDir, 'workouts.json');
const config = JSON.parse(readFileSync(join(dataDir, 'ironman-config.json'), 'utf8'));

const srcDir = resolve(repoRoot, process.argv[2] || process.env.COROS_DIR || 'coros-exports');

// --- Discipline buckets (FIT `sport` enum, lower-cased by fit-file-parser) ---
const bucketOf = (sport) =>
  sport === 'swimming' ? 'swim' : sport === 'cycling' ? 'bike' : sport === 'running' ? 'run' : null;
// Intensity factor when a session has no HR, per sport.
const DEFAULT_IF = { swim: 0.75, bike: 0.65, run: 0.8 };

// Parse one .FIT buffer into its session summaries (Promise-wrapped callback API).
function parseFit(buffer) {
  const parser = new FitParser({
    force: true,
    speedUnit: 'km/h',
    lengthUnit: 'm', // keep distances in METRES so the /1000 below yields km
    mode: 'list',
  });
  return new Promise((res) => {
    parser.parse(buffer, (err, data) => {
      if (err) {
        res({ sessions: [], records: [], lengths: [] });
        return;
      }
      res({ sessions: data.sessions ?? [], records: data.records ?? [], lengths: data.lengths ?? [] });
    });
  });
}

// Read every .fit in srcDir → a flat list of normalized activities.
async function loadActivities() {
  if (!existsSync(srcDir)) return null; // signal "no source dir"
  const files = readdirSync(srcDir).filter((f) => f.toLowerCase().endsWith('.fit'));
  if (!files.length) return { activities: [], workouts: [] };

  const activities = [];
  const workouts = [];
  for (const file of files) {
    let sessions, records, lengths;
    try {
      ({ sessions, records, lengths } = await parseFit(readFileSync(join(srcDir, file))));
    } catch (e) {
      console.warn(`[import-coros] Skipping unreadable ${file}: ${e.message}`);
      continue;
    }
    if (!sessions.length) {
      console.warn(`[import-coros] No sessions found in ${file} — skipped.`);
      continue;
    }
    for (const s of sessions) {
      const bucket = bucketOf(s.sport);
      if (!bucket) continue; // ignore walking/hiking/strength/etc.
      activities.push({
        bucket,
        start: s.start_time || s.timestamp,
        sec: s.total_timer_time ?? s.total_elapsed_time ?? 0,
        dist: s.total_distance ?? 0, // metres (lengthUnit: 'm')
        hr: s.avg_heart_rate || null,
      });
      const workout = sessions.length === 1 ? workoutTrace(bucket, s, records, lengths) : null;
      if (workout) workouts.push(workout);
    }
  }
  return { activities, workouts };
}

/**
 * One replayable workout for the public site.
 *
 * PRIVACY: this is an allowlist. Only the fields named below leave the .FIT
 * file. GPS position is never read, and only the calendar date is kept, not the
 * time of day. tests/import-coros.test.mjs fails if a location ever appears.
 */
export function workoutTrace(sport, session, records, lengths = [], samples = 480) {
  const start = new Date(session.start_time ?? NaN).getTime();
  const rows = records
    .map((r) => ({ ...r, t: (new Date(r.timestamp).getTime() - start) / 1000 }))
    .filter((r) => Number.isFinite(r.t) && r.t >= 0)
    .sort((a, b) => a.t - b.t);
  if (!Number.isFinite(start) || rows.length < 2) return null;

  // Skip the time the watch was paused, so kilometre splits match the watch.
  // In a pool the rests belong to the picture, so that clock keeps running.
  if (sport !== 'swim') {
    let paused = 0;
    for (let i = 1, before = rows[0].t; i < rows.length; i++) {
      const raw = rows[i].t;
      if (raw - before > 5) paused += raw - before - 1;
      before = raw;
      rows[i].t = raw - paused;
    }
  }

  const end = rows.at(-1).t;
  const num = (v) => (Number.isFinite(v) ? v : null);
  const mean = (list, key) => {
    const values = list.map((r) => num(r[key])).filter((v) => v !== null);
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  };
  const round = (v, digits = 0) => (v === null ? null : +v.toFixed(digits));

  const n = Math.min(samples, rows.length);
  const trace = { t: [], km: [], alt: [], hr: [], kmh: [], watt: [] };
  let cursor = 0;
  let km = 0;
  for (let i = 0; i < n; i++) {
    const until = (end * (i + 1)) / n;
    const bin = [];
    while (cursor < rows.length && rows[cursor].t <= until) bin.push(rows[cursor++]);
    km = Math.max(km, ...bin.map((r) => (num(r.distance) ?? 0) / 1000));
    trace.t.push(Math.round(until));
    trace.km.push(round(km, 3));
    trace.alt.push(round(mean(bin, 'altitude'), 1));
    trace.hr.push(round(mean(bin, 'heart_rate')));
    trace.kmh.push(round(mean(bin, 'speed'), 1));
    trace.watt.push(round(mean(bin, 'power')));
  }
  // Drop channels the watch did not record (e.g. elevation in a pool).
  for (const key of Object.keys(trace)) if (trace[key].every((v) => v === null)) delete trace[key];

  const date = iso(start);
  return {
    id: `${sport}-${date}`,
    sport,
    date,
    km: round((session.total_distance ?? 0) / 1000, 3),
    seconds: Math.round(session.total_timer_time ?? end),
    ascent: num(session.total_ascent),
    avgHr: num(session.avg_heart_rate),
    maxHr: num(session.max_heart_rate),
    ...(sport === 'swim' && {
      pool: num(session.pool_length),
      // [start second, seconds taken] for every length actually swum.
      lengths: lengths
        .filter((l) => l.length_type === 'active')
        .map((l) => [
          Math.round((new Date(l.start_time).getTime() - start) / 1000),
          Math.round(l.total_timer_time ?? l.total_elapsed_time ?? 0),
        ]),
    }),
    trace,
  };
}

export function aggregate(activities, settings = config, now = new Date()) {
  const lookbackWeeks = settings.lookbackWeeks ?? 20;
  const maxHr = settings.targets?.maxHr ?? 190;
  if (!Number.isInteger(lookbackWeeks) || lookbackWeeks < 1 || lookbackWeeks > 520) {
    throw new Error('lookbackWeeks must be an integer between 1 and 520.');
  }
  if (!Number.isFinite(maxHr) || maxHr <= 0) throw new Error('maxHr must be positive.');
  // Seed a continuous run of weeks (oldest → newest) so the x-axis has no gaps.
  const thisMonday = mondayOf(now);
  const byWeek = new Map();
  for (let i = 0; i < lookbackWeeks; i++) {
    const m = new Date(thisMonday);
    m.setUTCDate(m.getUTCDate() - (lookbackWeeks - 1 - i) * 7);
    byWeek.set(iso(m), {
      weekStart: iso(m),
      hours: { swim: 0, bike: 0, run: 0 },
      paceHours: { swim: 0, bike: 0, run: 0 },
      dist: { swim: 0, bike: 0, run: 0 },
      sessions: 0,
      load: 0,
      _hrSum: 0,
      _hrTime: 0,
    });
  }

  const totals = { sessions: 0, movingSeconds: 0, distanceKm: { swim: 0, bike: 0, run: 0 } };

  const seen = new Set();
  for (const a of activities) {
    const sport = a.bucket;
    const start = a.start == null ? NaN : new Date(a.start).getTime();
    if (!Object.hasOwn(DEFAULT_IF, sport) || !Number.isFinite(start) || start > now.getTime() ||
        !Number.isFinite(a.sec) || a.sec <= 0 || !Number.isFinite(a.dist) || a.dist < 0) continue;
    const identity = `${sport}:${start}:${a.sec}:${a.dist}`;
    if (seen.has(identity)) continue;
    seen.add(identity);
    const key = iso(mondayOf(start));
    const wk = byWeek.get(key);
    if (!wk) continue; // outside the lookback window

    const sec = a.sec || 0;
    const hr = Number.isFinite(a.hr) && a.hr > 0 ? a.hr : null;
    const intensity = hr ? Math.max(0.5, Math.min(1, hr / maxHr)) : DEFAULT_IF[sport];

    const km = (a.dist || 0) / 1000;
    wk.hours[sport] += sec / 3600;
    if (km > 0) wk.paceHours[sport] += sec / 3600;
    wk.dist[sport] += km;
    wk.sessions += 1;
    wk.load += (sec / 60) * intensity * 1.5;
    if (hr) { wk._hrSum += hr * sec; wk._hrTime += sec; }

    totals.sessions += 1;
    totals.movingSeconds += sec;
    totals.distanceKm[sport] += km;
  }

  const weeks = [...byWeek.values()].map((w) => ({
    weekStart: w.weekStart,
    hours: {
      swim: +w.hours.swim.toFixed(2),
      bike: +w.hours.bike.toFixed(2),
      run: +w.hours.run.toFixed(2),
    },
    distanceKm: {
      swim: +w.dist.swim.toFixed(2),
      bike: +w.dist.bike.toFixed(1),
      run: +w.dist.run.toFixed(2),
    },
    paceHours: Object.fromEntries(Object.entries(w.paceHours).map(([sport, hours]) => [sport, +hours.toFixed(4)])),
    sessions: w.sessions,
    avgHr: w._hrTime ? Math.round(w._hrSum / w._hrTime) : null,
    load: Math.round(w.load),
  }));

  return {
    weeks,
    totals: {
      sessions: totals.sessions,
      movingHours: +(totals.movingSeconds / 3600).toFixed(1),
      distanceKm: {
        swim: Math.round(totals.distanceKm.swim),
        bike: Math.round(totals.distanceKm.bike),
        run: Math.round(totals.distanceKm.run),
      },
    },
  };
}

/** Adds new workouts to the ones already committed; the same sport and day is replaced. */
export function mergeWorkouts(existing, incoming) {
  const byId = new Map([...existing, ...incoming].map((w) => [w.id, w]));
  return [...byId.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function writeWorkouts(workouts) {
  if (!workouts.length) return;
  const existing = existsSync(workoutsPath) ? JSON.parse(readFileSync(workoutsPath, 'utf8')).workouts : [];
  const out = {
    _README:
      'GENERATED by `npm run import:coros`. Replayable workouts without any GPS position or time of day.',
    workouts: mergeWorkouts(existing, workouts),
  };
  const temporaryPath = `${workoutsPath}.tmp`;
  writeFileSync(temporaryPath, JSON.stringify(out) + '\n');
  renameSync(temporaryPath, workoutsPath);
  console.log(`[import-coros] ${out.workouts.length} replayable workouts in ${workoutsPath}`);
}

async function main() {
  const loaded = await loadActivities();

  if (loaded === null) {
    console.log(`[import-coros] No '${srcDir}' folder — keeping committed data. (Export .FIT files from COROS into it; see README.)`);
    process.exit(0);
  }
  const { activities, workouts } = loaded;
  if (!activities.length) {
    console.log('[import-coros] No swim/bike/run sessions found in the .FIT files — keeping committed data.');
    process.exit(0);
  }

  writeWorkouts(workouts);

  const { weeks, totals } = aggregate(activities);
  if (!totals.sessions) {
    console.log('[import-coros] No valid sessions within the lookback window — keeping committed data.');
    return;
  }

  const out = {
    _README:
      'GENERATED from COROS .FIT exports — do not hand-edit; re-run `npm run import:coros`. Race/goal/targets/model come from ironman-config.json.',
    generatedAt: new Date().toISOString(),
    source: 'coros',
    athlete: config.athlete,
    race: config.race,
    goalFinish: config.goalFinish,
    raceDistanceKm: config.raceDistanceKm,
    targets: config.targets,
    model: config.model,
    totals,
    weeks,
  };
  // Finish writing before replacing the previous successful import.
  const temporaryPath = `${outPath}.tmp`;
  writeFileSync(temporaryPath, JSON.stringify(out, null, 2) + '\n');
  renameSync(temporaryPath, outPath);
  console.log(`[import-coros] Wrote ${weeks.length} weeks from ${totals.sessions} sessions to ${outPath}`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((err) => {
    console.error(`[import-coros] ${err.message}\n[import-coros] Keeping existing data file.`);
    process.exitCode = 1;
  });
}
