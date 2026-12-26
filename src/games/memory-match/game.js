/**
 * Memory Match — flip tiles, find the pairs.
 *
 * Contract (see src/games/loader.js):
 *   mount(rootEl): render the game into rootEl
 *   unmount():     clear any timers / listeners
 *
 * A 4×4 board of 8 emoji pairs. Score = moves (a move = flipping two tiles);
 * fewest moves wins. Best score is persisted to localStorage.
 */
import './game.css';
import { createBestScore } from '../best-score.js';
import { confetti } from '../../scripts/confetti.js';

const BEST_KEY = 'mm-best-moves';
const EMOJI = ['🐙', '🦊', '🌵', '🎲', '🚲', '🍜', '⛰️', '🛰️'];
const FLIP_BACK_MS = 750;

let timers = []; // module-scoped so unmount() can clear pending flips

function shuffled(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function mount(root) {
  unmount();
  const score = createBestScore(BEST_KEY);
  let first = null; // first face-up tile of the current move
  let lock = false; // ignore clicks while a mismatch flips back
  let moves = 0;
  let matched = 0;

  root.innerHTML = `
    <div class="mm">
      <div class="mm__hud">
        <p class="mm__status" data-status aria-live="polite">Find all ${EMOJI.length} pairs.</p>
        <button type="button" class="mm__restart" data-restart>Restart</button>
      </div>
      <div class="mm__board" data-board role="group" aria-label="Memory board: 16 tiles"></div>
      <dl class="mm__stats">
        <div class="mm__stat"><dt>Moves</dt><dd data-moves>0</dd></div>
        <div class="mm__stat"><dt>Pairs</dt><dd data-pairs>0 / ${EMOJI.length}</dd></div>
        <div class="mm__stat"><dt>Best</dt><dd data-best>–</dd></div>
      </dl>
    </div>
  `;

  const board = root.querySelector('[data-board]');
  const statusEl = root.querySelector('[data-status]');
  const movesEl = root.querySelector('[data-moves]');
  const pairsEl = root.querySelector('[data-pairs]');
  const bestEl = root.querySelector('[data-best]');

  const renderBest = () => {
    const b = score.get();
    bestEl.textContent = b ? `${b} moves` : '–';
  };

  function deal() {
    first = null;
    lock = false;
    moves = 0;
    matched = 0;
    movesEl.textContent = '0';
    pairsEl.textContent = `0 / ${EMOJI.length}`;
    statusEl.textContent = `Find all ${EMOJI.length} pairs.`;
    renderBest();

    board.innerHTML = '';
    shuffled([...EMOJI, ...EMOJI]).forEach((emoji) => {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'mm__tile';
      tile.dataset.emoji = emoji;
      tile.setAttribute('aria-label', 'Face-down tile');
      tile.innerHTML = `
        <span class="mm__face mm__face--back" aria-hidden="true"></span>
        <span class="mm__face mm__face--front" aria-hidden="true">${emoji}</span>
      `;
      board.appendChild(tile);
    });
  }

  function reveal(tile) {
    tile.classList.add('is-up');
    tile.setAttribute('aria-label', `Tile showing ${tile.dataset.emoji}`);
  }

  function hide(tile) {
    tile.classList.remove('is-up');
    tile.setAttribute('aria-label', 'Face-down tile');
  }

  function onBoardClick(e) {
    const tile = e.target.closest('.mm__tile');
    if (!tile || lock || tile.classList.contains('is-up')) return;

    reveal(tile);
    if (!first) {
      first = tile;
      return;
    }

    // Second tile of the move.
    moves++;
    movesEl.textContent = String(moves);
    const a = first;
    first = null;

    if (a.dataset.emoji === tile.dataset.emoji) {
      a.classList.add('is-matched');
      tile.classList.add('is-matched');
      a.disabled = true;
      tile.disabled = true;
      matched++;
      pairsEl.textContent = `${matched} / ${EMOJI.length}`;
      if (matched === EMOJI.length) finish();
    } else {
      lock = true;
      timers.push(
        window.setTimeout(() => {
          hide(a);
          hide(tile);
          lock = false;
        }, FLIP_BACK_MS)
      );
    }
  }

  function finish() {
    const isRecord = score.record(moves);
    const best = score.get();
    renderBest();
    confetti(board);
    statusEl.textContent = isRecord
      ? `All pairs in ${moves} moves. That is your new best.`
      : `All pairs in ${moves} moves. Your best is ${best}.`;
  }

  const onRestart = () => {
    timers.forEach(clearTimeout);
    timers = [];
    deal();
  };

  board.addEventListener('click', onBoardClick);
  root.querySelector('[data-restart]').addEventListener('click', onRestart);
  deal();

  mount._cleanup = () => {
    board.removeEventListener('click', onBoardClick);
    root.querySelector('[data-restart]').removeEventListener('click', onRestart);
  };
}

export function unmount() {
  timers.forEach(clearTimeout);
  timers = [];
  if (typeof mount._cleanup === 'function') mount._cleanup();
  mount._cleanup = null;
}
