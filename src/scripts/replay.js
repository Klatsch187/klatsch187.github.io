/** Draws and plays one workout from src/data/workouts.json, or the newest ride from src/data/derny.json. */
import derny from '../data/derny.json';
import { workouts, clock, tempo } from '../lib/workouts.js';

const list = derny.ride ? [...workouts, { ...derny.ride, sport: 'trainer' }] : workouts;

const SPEED = 120; // times faster than real life
const SHADES = 24;
const W = 1000, H = 300;

const niceStep = (span, count) => {
  const raw = span / count, power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw);
};
/** The last group is for seconds without a heart rate. */
const shade = (k) => (k === SHADES ? 'var(--hr-none)' : `color-mix(in oklab, var(--hr-low), var(--hr-high) ${Math.round((k / (SHADES - 1)) * 100)}%)`);

export function createReplay(board) {
  const $ = (name) => board.querySelector(`[data-${name}]`);
  const value = (name) => board.querySelector(`[data-v="${name}"]`);
  const chart = $('chart'), plot = $('plot'), head = $('head'), toggle = $('toggle'), seek = $('seek'), pool = $('pool');
  let w, view, time = 0, playing = false, frame = 0, last = 0;

  // ---- geometry ----------------------------------------------------------------
  /** Hills: distance across, elevation up, coloured by heart rate. */
  function hills() {
    const { t, km, alt, hr } = w.trace;
    const first = alt.findIndex((a) => a !== null);
    const a = alt.map((v, i) => v ?? alt[Math.max(first, i - 1)] ?? alt[first]);
    const low = Math.min(...a), high = Math.max(...a);
    const step = niceStep(high - low, 4);
    const base = Math.floor((low - step * 0.35) / step) * step, top = high + (high - low) * 0.12;
    const x = (k) => (k / w.km) * W, y = (m) => H - ((m - base) / (top - base)) * H;
    const [h0, h1] = span(hr);
    const groups = Array.from({ length: SHADES }, () => '');
    for (let i = 1; i < km.length; i++) {
      if (km[i] <= km[i - 1]) continue;
      const k = bucket(((hr[i] ?? h0) - h0) / (h1 - h0));
      // A sliver of overlap hides the seams between neighbours.
      groups[k] += `M${x(km[i - 1]).toFixed(2)} ${H}V${y(a[i - 1]).toFixed(1)}L${(x(km[i]) + 0.5).toFixed(2)} ${y(a[i]).toFixed(1)}V${H}Z`;
    }
    const every = niceStep(w.km, board.clientWidth < 600 ? 3 : 8);
    return {
      groups, hr: [h0, h1], yTicks: range(base + step, top, step).map((m) => [1 - (m - base) / (top - base), `${m} m`]),
      xTicks: range(0, w.km, every).map((k) => [k / w.km, `${k} km`]),
      at(i, f) {
        const j = Math.min(km.length - 1, i + 1);
        const k = km[i] + (km[j] - km[i]) * f, m = a[i] + (a[j] - a[i]) * f;
        return { x: k / w.km, y: y(m) / H, km: k, alt: m };
      },
      seconds: (fx) => {
        const target = fx * w.km, i = Math.max(1, km.findIndex((k) => k >= target));
        return t[i - 1] + ((target - km[i - 1]) / (km[i] - km[i - 1] || 1)) * (t[i] - t[i - 1]);
      },
    };
  }

  /** Pool: one bar per length, as tall as the seconds it took. */
  function lengths() {
    const { t, hr } = w.trace;
    const end = t.at(-1), top = Math.max(...w.lengths.map((l) => l[1])) * 1.18;
    const [h0, h1] = span(hr);
    const groups = Array.from({ length: SHADES }, () => '');
    for (const [s, d] of w.lengths) {
      const beats = hr.filter((_, i) => t[i] >= s && t[i] <= s + d);
      const mean = beats.reduce((x, y) => x + y, 0) / (beats.length || 1);
      const x0 = (s / end) * W + 0.7, x1 = ((s + d) / end) * W - 0.7, y = H - (d / top) * H;
      groups[bucket((mean - h0) / (h1 - h0))] += `M${x0.toFixed(2)} ${H}V${y.toFixed(1)}H${x1.toFixed(2)}V${H}Z`;
    }
    return {
      groups, hr: [h0, h1], yTicks: range(10, top, 10).map((s) => [1 - s / top, `${s} s`]),
      xTicks: range(0, end / 60, board.clientWidth < 600 ? 20 : 10).map((m) => [(m * 60) / end, `${m} min`]),
      at() {
        const i = w.lengths.findLastIndex((l) => l[0] <= time);
        const [s, d] = w.lengths[Math.max(0, i)];
        return { x: time / end, y: i >= 0 && time <= s + d ? 1 - d / top : 1 };
      },
      seconds: (fx) => fx * end,
    };
  }

  /** On the trainer: time across, watts up. There are no hills and no kilometres. */
  function watts() {
    const { t, watt, hr } = w.trace;
    const end = t.at(-1), high = Math.max(...watt), step = niceStep(high, 4), top = high * 1.12;
    const [h0, h1] = span(hr);
    const groups = Array.from({ length: SHADES + 1 }, () => '');
    watt.forEach((p, i) => {
      const x0 = ((t[i - 1] ?? 0) / end) * W, x1 = Math.min(W, (t[i] / end) * W + 0.5);
      groups[hr[i] === null ? SHADES : bucket((hr[i] - h0) / (h1 - h0 || 1))] += `M${x0.toFixed(2)} ${H}V${(H - (p / top) * H).toFixed(1)}H${x1.toFixed(2)}V${H}Z`;
    });
    return {
      groups, hr: [h0, h1], yTicks: range(step, top, step).map((p) => [1 - p / top, `${p} W`]),
      xTicks: range(0, end / 60, niceStep(end / 60, board.clientWidth < 600 ? 4 : 8)).map((m) => [(m * 60) / end, `${m} min`]),
      at: (i) => ({ x: time / end, y: 1 - watt[i] / top }),
      seconds: (fx) => fx * end,
    };
  }
  const span = (hr) => { const v = hr.filter((x) => x !== null); return v.length ? [Math.min(...v), Math.max(...v)] : [0, 0]; };
  const bucket = (f) => Math.round(Math.min(1, Math.max(0, f)) * (SHADES - 1));
  const range = (from, to, step) => { const r = []; for (let v = from; v <= to + 1e-9; v += step) r.push(+v.toFixed(6)); return r; };

  // ---- drawing -----------------------------------------------------------------
  function build() {
    view = w.sport === 'swim' ? lengths() : w.sport === 'trainer' ? watts() : hills();
    const what = { swim: 'Seconds for every pool length', trainer: 'Power over time' }[w.sport] ?? 'Elevation along the route';
    plot.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${what}, coloured by heart rate.${w.sport === 'trainer' ? '' : ' The numbers are in the table below.'}">
      ${view.yTicks.map(([y]) => `<line class="grid" x1="0" x2="${W}" y1="${y * H}" y2="${y * H}"/>`).join('')}
      ${view.groups.map((d, k) => (d ? `<path d="${d}" style="fill:${shade(k)}"/>` : '')).join('')}
      <rect class="ahead" x="0" y="0" width="${W}" height="${H}"/></svg>`;
    $('y').innerHTML = view.yTicks.map(([y, text]) => `<span style="top:${y * 100}%">${text}</span>`).join('');
    $('x').innerHTML = view.xTicks.map(([x, text]) => `<span style="left:min(${x * 100}%, 100% - 1em)">${text}</span>`).join(''); // the last one keeps off the edge
    head.innerHTML = '<i></i><b></b>';
    $('low').textContent = `${view.hr[0]} bpm`;
    $('high').textContent = `${view.hr[1]} bpm`;
    for (const el of board.querySelectorAll('[data-only]')) el.hidden = !w.trace[el.dataset.only]?.some((v) => v !== null);
    if (w.sport === 'trainer') return paint();
    board.querySelector('[data-k="place"]').textContent = w.sport === 'swim' ? 'Length' : 'Distance';
    board.querySelector('[data-k="tempo"]').textContent = w.sport === 'bike' ? 'Speed' : 'Pace';
    pool.hidden = w.sport !== 'swim';
    if (w.sport === 'swim') {
      const rope = (y) => `<line x1="0" x2="1000" y1="${y}" y2="${y}" stroke="#d8232a" stroke-width="7"/><line x1="0" x2="1000" y1="${y}" y2="${y}" stroke="#fff" stroke-width="7" stroke-dasharray="24 24"/>`;
      pool.innerHTML = `<svg viewBox="0 0 1000 84" preserveAspectRatio="none" aria-hidden="true"><rect width="1000" height="84" style="fill:var(--sea)"/><line x1="60" x2="940" y1="42" y2="42" stroke="#0a6eb4" stroke-width="7" opacity=".45"/>${rope(5)}${rope(79)}</svg><b class="swimmer"></b>`;
      Object.assign(pool.querySelector('.swimmer').style, { position: 'absolute', top: '50%', width: '26px', height: '26px', margin: '-13px 0 0 -13px', background: '#ffc800', border: '2px solid #000', rotate: '45deg' });
    }
    paint();
  }

  function paint() {
    const { t, hr, kmh, watt } = w.trace;
    const end = t.at(-1);
    // A point of a trainer ride stands for the seconds before it, one of a watch for its moment.
    let i = t.findIndex((s) => s > time) - (w.sport === 'trainer' ? 0 : 1);
    if (time >= end) i = t.length - 1;
    i = Math.max(0, i);
    const f = i < t.length - 1 ? Math.min(1, Math.max(0, (time - t[i]) / (t[i + 1] - t[i]))) : 0;
    const p = view.at(i, f);
    const pace = kmh && tempo(w.sport, kmh[i]);
    const small = (n, unit) => `${n} <small>${unit}</small>`;

    let spoken;
    if (w.sport === 'swim') {
      const k = w.lengths.findLastIndex((l) => l[0] <= time);
      const [s, d] = w.lengths[Math.max(0, k)];
      const swimming = time <= s + d;
      const g = swimming ? (time - s) / d : 1;
      const across = k % 2 === 0 ? g : 1 - g;
      pool.querySelector('.swimmer').style.left = `${2 + across * 96}%`;
      value('place').innerHTML = small(k + 1, `of ${w.lengths.length}`);
      value('tempo').innerHTML = swimming ? small(clock((d / w.pool) * 100), 'per 100 m') : 'Rest';
      spoken = `length ${k + 1} of ${w.lengths.length}`;
    } else if (w.sport === 'trainer') {
      spoken = `${watt[i]} W`;
    } else {
      value('place').innerHTML = small(p.km.toFixed(1), 'km');
      value('alt').innerHTML = small(Math.round(p.alt), 'm');
      value('tempo').innerHTML = small(pace.value, pace.unit);
      spoken = `${p.km.toFixed(1)} km, ${Math.round(p.alt)} m`;
    }
    value('hr').innerHTML = small(hr[i] ?? '–', 'bpm');
    if (watt) value('watt').innerHTML = small(watt[i] ?? '–', 'W');
    value('clock').textContent = clock(time);
    board.style.setProperty('--bpm', hr[i] || 120);

    const [line, marker] = head.children;
    line.style.left = marker.style.left = `${p.x * 100}%`;
    marker.style.top = `${p.y * 100}%`;
    const ahead = plot.querySelector('.ahead');
    ahead.setAttribute('x', p.x * W);
    ahead.setAttribute('width', Math.max(0, W - p.x * W));
    seek.value = Math.round((time / end) * 1000);
    seek.style.setProperty('--fill', `${(time / end) * 100}%`);
    seek.setAttribute('aria-valuetext', `${clock(time)}, ${spoken}, heart rate ${hr[i] ?? 'unknown'}`);
  }

  // ---- playing -----------------------------------------------------------------
  function step(now) {
    if (!playing) return;
    time = Math.min(w.trace.t.at(-1), time + ((now - last) / 1000) * SPEED);
    last = now;
    paint();
    if (time >= w.trace.t.at(-1)) return pause();
    frame = requestAnimationFrame(step);
  }
  function play() {
    if (time >= w.trace.t.at(-1)) time = 0;
    playing = true;
    toggle.textContent = 'Pause';
    last = performance.now();
    frame = requestAnimationFrame(step);
  }
  function pause() {
    playing = false;
    cancelAnimationFrame(frame);
    toggle.textContent = 'Play';
  }
  function open(id) {
    pause();
    w = list.find((x) => x.id === id);
    // Open half-way along, so the picture already shows what it does, and where there is a heart rate.
    const { t, hr } = w.trace, middle = t.at(-1) * 0.42;
    time = t.find((s, i) => s >= middle && hr[i] !== null) ?? middle;
    build();
  }

  toggle.addEventListener('click', () => (playing ? pause() : play()));
  seek.addEventListener('input', () => { pause(); time = (seek.value / 1000) * w.trace.t.at(-1); paint(); });
  const scrub = (e) => {
    const box = plot.getBoundingClientRect();
    time = view.seconds(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)));
    paint();
  };
  let held = false;
  chart.addEventListener('pointerdown', (e) => { held = true; pause(); scrub(e); });
  addEventListener('pointerup', () => { held = false; });
  addEventListener('pointercancel', () => { held = false; });
  // With a mouse, pointing is enough. On touch, drag sideways.
  chart.addEventListener('pointermove', (e) => { if (held || (e.pointerType === 'mouse' && !playing)) scrub(e); });
  let width = board.clientWidth;
  addEventListener('resize', () => { if (board.clientWidth !== width) { width = board.clientWidth; build(); } });

  open(board.dataset.replay);
  return { open };
}
