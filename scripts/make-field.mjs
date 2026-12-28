/**
 * Writes src/data/field.json: the times of everyone aged 18 to 24 who finished
 * IRONMAN Switzerland in Thun, as 101 steps from the fastest to the slowest.
 *
 * Needs ironman_dataset_deidentified.csv (626 MB, no names in it, CC BY 4.0)
 * from https://doi.org/10.5281/zenodo.23421027:
 *
 *   node scripts/make-field.mjs path/to/ironman_dataset_deidentified.csv
 */
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../src/data/field.json', import.meta.url));
const RACE = /IRONMAN Switzerland Thun/i, AGE = '18-24';
const LEGS = { swim: 'swim_sec', bike: 'bike_sec', run: 'run_sec', finish: 'overall_sec' };

/** One line of the file. Fields may stand in quotes, with "" for a quote. */
export function cells(line) {
  if (!line.includes('"')) return line.split(',');
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(([, quoted, bare]) => (quoted === undefined ? bare : quoted.replaceAll('""', '"')));
}

/** 101 values from the smallest to the largest, in equal steps through the crowd. */
export function steps(values) {
  const list = [...values].sort((a, b) => a - b);
  return Array.from({ length: 101 }, (_, i) => {
    const at = (i / 100) * (list.length - 1), low = Math.floor(at);
    return Math.round(list[low] + (list[Math.min(low + 1, list.length - 1)] - list[low]) * (at - low));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [path] = process.argv.slice(2);
  if (!path) { console.error('Which file? See the comment at the top of this script.'); process.exit(1); }
  const times = Object.fromEntries(Object.keys(LEGS).map((leg) => [leg, []])), years = new Set();
  let head = null, finishers = 0;
  for await (const line of createInterface({ input: createReadStream(path), crlfDelay: Infinity })) {
    if (!head) { head = Object.fromEntries(cells(line).map((name, i) => [name, i])); continue; }
    if (!RACE.test(line)) continue;
    const row = cells(line), get = (name) => row[head[name]];
    if (get('race_type') !== 'im' || get('finish_status') !== 'FIN' || get('age_group').slice(1) !== AGE) continue;
    finishers++;
    years.add(+get('race_year'));
    // A leg the timing mat missed is written down as 0.
    for (const [leg, name] of Object.entries(LEGS)) if (+get(name) > 0) times[leg].push(+get(name));
  }
  if (!finishers) { console.error('No finishers found. Is it the right file?'); process.exit(1); }
  const old = JSON.parse(readFileSync(FILE, 'utf8'));
  const field = { ...old, finishers, years: [Math.min(...years), Math.max(...years)], times: Object.fromEntries(Object.entries(times).map(([leg, v]) => [leg, steps(v)])) };
  writeFileSync(FILE, `${JSON.stringify(field, null, 2).replace(/\[[^\[\]]*\]/g, (list) => list.replace(/\s+/g, ' ').replace('[ ', '[').replace(' ]', ']'))}\n`);
  console.log(`${finishers} finishers, ${Math.min(...years)} to ${Math.max(...years)}.`);
}
