/**
 * Heart rate that can't be right, found the way Derny does it since version 1.9. The log keeps what was recorded, so it
 * has to be sorted out again here. Copied from github.com/Klatsch187/Derny: src/lib/metrics/heart.ts. If it changes
 * there, change it here.
 */
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
/** Without a number, the last one still counts. */
const held = (xs) => { let last = 0; return xs.map((x) => (last = x ?? last)); };

/** Seconds until the heart has answered to other watts by two thirds: a quick heart and a slow one. */
const [QUICK, SLOW] = [30, 75];
/** Seconds after which it has come down from something harder. */
const REST = 300;
/** Beats per minute below what was seen before that can't be right, and those that can't either right next to them. */
const [FAR, NEAR] = [20, 8];
/** Later in a ride the heart is faster anyway: by so much, and by so much more every minute. */
const [LATER, DRIFT] = [15, 0.15];

/**
 * Heart rate without the stretches that can't be right, and how many seconds they have. A watch may count the pedal
 * strokes instead of the heartbeats, and a strap may slip. Then the heart seems slower than the same ride has shown it
 * at less power, which would pass for fitness. `pauses` say at which second the ride was paused, and for how long.
 */
export function believable({ power, heart, cadence }, pauses = []) {
  const n = heart.length;
  const watts = held(power);
  /** What the heart answers to at the very least, and at most. */
  const low = new Float64Array(n);
  const high = new Float64Array(n);
  const paused = new Map(pauses.map((p) => [p.at, p.ms / 1000]));
  for (let i = 0; i < n; i++) {
    const rest = paused.get(i) ?? 0;
    const w = watts[i] ?? 0;
    const a = (low[i - 1] ?? 0) * Math.exp(-rest / QUICK);
    const b = (high[i - 1] ?? 0) * Math.exp(-rest / SLOW);
    low[i] = a + (w - a) / (w > a ? SLOW : QUICK);
    high[i] = b + (w - b) / (w > b ? QUICK : SLOW);
  }
  const bpm = new Float64Array(n); // over 15 s, 0 if there is none
  for (let i = 0; i < n; i++) bpm[i] = mean(heart.slice(Math.max(0, i - 7), i + 8).filter((x) => x));
  /** The most or the least of some seconds, looking at every 15th. */
  const among = (xs, from, to, pick) => {
    let out = xs[from];
    for (let k = from; k <= to; k += 15) out = pick(out, xs[k]);
    return out;
  };

  /** What the heart rate should be at least, by everything on one side of a second. */
  const least = new Float64Array(n);
  const look = (from, step, off, drift) => {
    const seen = new Float64Array(300); // the highest heart rate that has lasted, up to every power in steps of 10 W
    for (let i = from; i >= 0 && i < n; i += step) {
      least[i] = Math.max(least[i], seen[Math.min(299, Math.floor(low[i] / 10 + 1.5))] - off + drift * i);
      const lasting = i < 60 || i >= n - 60 ? 0 : among(bpm, i - 60, i + 60, Math.min) - drift * i;
      for (let b = Math.ceil(among(high, Math.max(0, i - REST), i, Math.max) / 10); b < 300 && seen[b] < lasting; b++) seen[b] = lasting;
    }
  };
  look(0, 1, 0, 0);
  look(n - 1, -1, LATER, DRIFT / 60);

  const out = heart.slice();
  let lost = 0;
  for (let i = 0; i < n; i++) {
    let end = i;
    let far = 0;
    for (; end < n && (!bpm[end] || least[end] - bpm[end] >= NEAR); end++) {
      if (bpm[end] && (least[end] - bpm[end] >= FAR || Math.abs(bpm[end] - (cadence[end] ?? 0)) <= 3)) far++;
    }
    if (far >= 20) {
      // It goes wrong within seconds, and takes longer to find the way back.
      for (let k = Math.max(0, i - 15); k < Math.min(n, end + 30); k++) if (out[k]) (out[k] = null), lost++;
    }
    i = Math.max(i, end);
  }
  // Which part is right can only be told if most of it is.
  return lost * 2 > heart.filter((x) => x).length ? { heart, lost: 0 } : { heart: out, lost };
}
