/**
 * Reaction Time — sample game proving the "self-contained module" pattern.
 *
 * Contract (see src/games/loader.js):
 *   mount(rootEl): render the game into rootEl
 *   unmount():     clear any timers / listeners
 *
 * State machine:
 *   idle -> waiting -> ready -> result        (normal flow)
 *   waiting -> tooSoon                         (clicked too early)
 * Best score is persisted to localStorage.
 */
import './game.css';
import { createBestScore } from '../best-score.js';
import { confetti } from '../../scripts/confetti.js';

const BEST_KEY = 'rt-best-ms';
let activeTimeout = null; // module-scoped so unmount() can clear it

export function mount(root) {
  unmount();
  const score = createBestScore(BEST_KEY);
  let state = 'idle';
  let openAt = 0; // timestamp when the trail opened
  const attempts = [];

  root.innerHTML = `
    <div class="rt">
      <div class="rt__stage" data-state="idle" role="button" tabindex="0"
           aria-label="Reaction test. Activate to start, then activate again as soon as the trail opens.">
        <div>
          <p class="rt__big" data-big>Ready?</p>
          <p class="rt__sub" data-sub>Click, tap or press Space to start</p>
        </div>
      </div>
      <dl class="rt__stats" aria-live="polite">
        <div class="rt__stat"><dt>Last</dt><dd data-last>–</dd></div>
        <div class="rt__stat"><dt>Average</dt><dd data-avg>–</dd></div>
        <div class="rt__stat"><dt>Best</dt><dd data-best>–</dd></div>
      </dl>
    </div>
  `;

  const stage = root.querySelector('.rt__stage');
  const big = root.querySelector('[data-big]');
  const sub = root.querySelector('[data-sub]');
  const lastEl = root.querySelector('[data-last]');
  const avgEl = root.querySelector('[data-avg]');
  const bestEl = root.querySelector('[data-best]');

  const renderBest = () => {
    const b = score.get();
    bestEl.textContent = b ? `${b} ms` : '–';
  };
  renderBest();

  function setState(next) {
    state = next;
    stage.dataset.state = next;
  }

  function startWaiting() {
    setState('waiting');
    big.textContent = 'Trail closed';
    sub.textContent = 'Wait for the yellow sign';
    const delay = 1200 + Math.random() * 2600; // 1.2s–3.8s
    activeTimeout = window.setTimeout(() => {
      activeTimeout = null;
      setState('ready');
      big.textContent = 'Go!';
      sub.textContent = 'Now';
      openAt = performance.now();
    }, delay);
  }

  function recordResult(ms) {
    attempts.push(ms);
    lastEl.textContent = `${ms} ms`;
    const avg = Math.round(attempts.reduce((a, b) => a + b, 0) / attempts.length);
    avgEl.textContent = `${avg} ms`;

    const before = score.get();
    if (score.record(ms) && before) {
      sub.textContent = 'Your new best. Press to go again';
      confetti(stage);
    }
    renderBest();
  }

  function handleActivate() {
    switch (state) {
      case 'idle':
      case 'result':
      case 'tooSoon':
        startWaiting();
        break;
      case 'waiting':
        // Reacted before the trail opened.
        if (activeTimeout) clearTimeout(activeTimeout);
        setState('tooSoon');
        big.textContent = 'Too early';
        sub.textContent = 'Press to try again';
        break;
      case 'ready': {
        const ms = Math.round(performance.now() - openAt);
        setState('result');
        big.textContent = `${ms} ms`;
        sub.textContent = 'Press to go again';
        recordResult(ms);
        break;
      }
    }
  }

  function onKey(e) {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (e.repeat) return;
      handleActivate();
    }
  }

  stage.addEventListener('click', handleActivate);
  stage.addEventListener('keydown', onKey);

  // Save handlers for unmount.
  mount._cleanup = () => {
    if (activeTimeout) clearTimeout(activeTimeout);
    stage.removeEventListener('click', handleActivate);
    stage.removeEventListener('keydown', onKey);
  };
}

export function unmount() {
  if (activeTimeout) clearTimeout(activeTimeout);
  activeTimeout = null;
  if (typeof mount._cleanup === 'function') mount._cleanup();
  mount._cleanup = null;
}
