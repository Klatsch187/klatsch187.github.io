/** Keep scores usable for this visit even if browser storage is unavailable. */
export function createBestScore(key) {
  let best = null;
  try {
    const saved = Number(localStorage.getItem(key));
    if (Number.isFinite(saved) && saved > 0) best = saved;
  } catch {
    // Storage can be blocked independently of JavaScript.
  }

  return {
    get: () => best,
    record(value) {
      if (!Number.isFinite(value) || value <= 0 || (best !== null && value >= best)) return false;
      best = value;
      try { localStorage.setItem(key, String(best)); } catch { /* Keep the in-memory score. */ }
      return true;
    },
  };
}
