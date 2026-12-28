/**
 * Locks the films in src/content/trips, see "Films" in the README.
 *   npm run lock:films                     replaces every plain YouTube address by a locked one
 *   npm run lock:films -- --new-password   sets or changes the password, and locks every film again
 * The password is only asked for the second one, and never written down.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createLock, isLocked, lockFilm, openFilm, openLock } from '../src/lib/film-lock.js';
import { isTall, youtubeId } from '../src/lib/youtube.js';

const lockFile = new URL('../src/data/film-lock.json', import.meta.url);
const tripsDir = new URL('../src/content/trips/', import.meta.url);
const stop = (message) => { console.error(message); process.exit(1); };

/** Asks without showing what is typed. */
function ask(question) {
  return new Promise((resolve) => {
    const prompt = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    process.stdout.write(question);
    prompt._writeToOutput = () => {};
    prompt.question('', (answer) => { prompt.close(); process.stdout.write('\n'); resolve(answer.trim()); });
  });
}

let lock = existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, 'utf8')) : null;
let secret = null;
const renew = process.argv.includes('--new-password');
if (!lock && !renew) stop('There is no password yet. Set one with: npm run lock:films -- --new-password');
if (renew) {
  if (lock) {
    secret = await openLock(process.env.OLD_FILM_PASSWORD ?? await ask('Old password: '), lock);
    if (!secret) stop('That is not the old password. Nothing was changed.');
  }
  const password = process.env.FILM_PASSWORD ?? await ask('New password: ');
  if (password.trim().length < 12) stop('Take at least 12 characters, a few words for example. Nothing was changed.');
  if (!process.env.FILM_PASSWORD && password !== await ask('Once more: ')) stop('Those were two different passwords. Nothing was changed.');
  lock = await createLock(password);
}

// Everything is worked out before the first file is written.
const changed = [];
let count = 0;
for (const name of readdirSync(tripsDir).filter((file) => file.endsWith('.md'))) {
  const file = new URL(name, tripsDir), before = readFileSync(file, 'utf8');
  let after = '';
  for (const line of before.split(/(?<=\n)/)) {
    const [, start, value, end] = line.match(/^(\s+(?:- )?url:\s*)["']?([^\s"']+)["']?(\s*)$/) ?? [];
    const id = value && (isLocked(value) ? secret && await openFilm(value, secret) : youtubeId(value));
    if (!id) { after += line; continue; }
    after += `${start}${await lockFilm(id, lock)}${end}`;
    if (isTall(value)) after += `${start.replace('- ', '  ').match(/^\s+/)[0]}tall: true${end}`;
    count++;
  }
  if (after !== before) changed.push([file, after]);
}
if (renew) writeFileSync(lockFile, `${JSON.stringify({ _README: 'The lock on the films, made by npm run lock:films -- --new-password. May be public: it holds no password and no address.', ...lock }, null, 2)}\n`);
for (const [file, text] of changed) writeFileSync(file, text);
console.log(`${count} film${count === 1 ? '' : 's'} locked.`);
