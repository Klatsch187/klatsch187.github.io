/**
 * A split-flap display, like the departure boards in railway stations.
 *
 * Ported to plain JavaScript from beUI's SplitFlap component
 * (https://beui.dev, https://github.com/starc007/ui-components).
 * Copyright (c) 2026 Saurabh Chauhan, MIT License, see THIRD_PARTY.md.
 * Changed: no React or Tailwind, one shared drum with accented letters.
 */

/** The order of the flaps on every tile, like the drum of a real board. */
const DRUM = " ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜÉÈÍÓÚ0123456789:.,-/!?&'+";
const FALL_EASING = 'cubic-bezier(0.4, 0, 1, 1)';
const LAND_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
// The bottom half picks up the falling flap mid-swing, so it starts fast.
const SWING_EASING = 'cubic-bezier(0.3, 0.3, 0.8, 0.6)';
const SPIN_PACE = 0.7; // flaps before the last one turn faster
const LAND_STRETCH = 1.9; // the last flap's landing, bounce included
const BOUNCE_DEG = 14;
const JITTER = 0.14; // so a row never turns in lockstep

function jitter(seed, step) {
  const noise = Math.sin(seed * 12.9898 + step * 78.233) * 43758.5453;
  return 1 + ((noise - Math.floor(noise)) * 2 - 1) * JITTER;
}

/** Next flap on the way to `to`, skipping ahead so at most `most` remain. */
function nextCharacter(from, to, most) {
  const size = DRUM.length, target = DRUM.indexOf(to);
  if (target === -1) return to;
  const current = DRUM.indexOf(from);
  const distance = current === -1 ? size : (target - current + size) % size;
  if (distance > most) return DRUM[(target - most + 1 + size) % size];
  return DRUM[(current + 1) % size];
}

const half = (kind, letter) => `<span class="flap__half flap__half--${kind}"><span class="flap__letter">${letter}</span><i></i></span>`;

function createTile(seed, first, { most, seconds, stagger }) {
  const el = document.createElement('span');
  el.className = 'flap';
  el.innerHTML = half('top', first) + half('bottom', first) + half('top flap__half--fall', first) + half('bottom flap__half--land', first);
  const [top, bottom, fall, land] = el.children;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let shown = first, goal = first, running = false;

  const write = (part, letter) => { part.firstChild.textContent = letter; };
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  let animations = [];
  const play = (node, frames, duration) => {
    animations.push(node.animate(frames, { duration, fill: 'forwards' }));
    return sleep(duration); // a timer also finishes in a background tab
  };

  async function flip(from, to, last, step) {
    if (calm.matches) { write(top, to); write(bottom, to); return; }
    const pace = seconds * 1000 * jitter(seed, step);
    const down = last ? pace : pace * SPIN_PACE, up = last ? pace * LAND_STRETCH : pace * SPIN_PACE;
    write(top, to); write(bottom, from); write(fall, from); write(land, to);
    fall.style.visibility = land.style.visibility = 'visible';
    await Promise.all([
      play(fall, [{ transform: 'rotateX(0deg)', easing: FALL_EASING }, { transform: 'rotateX(-90deg)' }], down),
      play(fall.lastChild, [{ opacity: 0, easing: FALL_EASING }, { opacity: 0.4 }], down),
      play(top.lastChild, [{ opacity: 0.3, easing: FALL_EASING }, { opacity: 0 }], down),
      play(bottom.lastChild, [{ opacity: 0, easing: FALL_EASING }, { opacity: 0.25 }], down),
    ]);
    await Promise.all([
      play(land, last
        ? [
            { transform: 'rotateX(90deg)', easing: SWING_EASING },
            { transform: 'rotateX(0deg)', offset: 0.55, easing: LAND_EASING },
            { transform: `rotateX(${BOUNCE_DEG}deg)`, offset: 0.75, easing: FALL_EASING },
            { transform: 'rotateX(0deg)' },
          ]
        : [{ transform: 'rotateX(90deg)', easing: SWING_EASING }, { transform: 'rotateX(0deg)' }], up),
      play(land.lastChild, [{ opacity: 0.4, easing: SWING_EASING }, { opacity: 0 }], up),
    ]);
    write(bottom, to);
    fall.style.visibility = land.style.visibility = 'hidden';
    for (const a of animations) a.cancel();
    animations = [];
  }

  async function show(letter) {
    goal = letter;
    if (running || shown === goal) return; // a running tile steers to the new goal by itself
    running = true;
    if (!calm.matches) await sleep(seed * stagger * 1000);
    for (let step = 0; shown !== goal; step++) {
      const next = calm.matches ? goal : nextCharacter(shown, goal, most);
      await flip(shown, next, next === goal, step);
      shown = next;
    }
    running = false;
  }
  return { el, show };
}

/**
 * Turns `root` into a row of `length` tiles. Returns a function that shows a
 * text, padded or cut to fit. Screen readers never see the tiles: keep the
 * same information in ordinary text next to it.
 */
export function splitFlap(root, { length, text = '', most = 9, seconds = 0.085, stagger = 0.03 } = {}) {
  const fit = (value) => value.toUpperCase().slice(0, length).padEnd(length);
  const tiles = Array.from(fit(text), (letter, i) => createTile(i, letter, { most, seconds, stagger }));
  root.classList.add('flaps');
  root.style.setProperty('--tiles', length);
  root.setAttribute('aria-hidden', 'true');
  root.replaceChildren(...tiles.map((t) => t.el));
  return (value) => Array.from(fit(value), (letter, i) => tiles[i].show(letter));
}
