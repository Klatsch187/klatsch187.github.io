/** UTC calendar dates keep imports and generated weeks stable across machines. */
export const isoDate = (date) => new Date(date).toISOString().slice(0, 10);

export function mondayOf(date) {
  const monday = new Date(date);
  const day = monday.getUTCDay();
  monday.setUTCDate(monday.getUTCDate() + (day === 0 ? -6 : 1 - day));
  monday.setUTCHours(0, 0, 0, 0);
  return monday;
}

/** Whole calendar days from today to a race date; negative once it has passed. */
export function daysUntil(date, now = new Date()) {
  const race = Date.parse(`${date}T00:00:00Z`);
  return Math.round((race - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}

export function raceCountdown(date, now = new Date()) {
  const race = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(race)) return 'Race date to be confirmed:';
  const days = daysUntil(date, now);
  if (days < 0) return 'Scheduled race date has passed:';
  if (days === 0) return 'Today is the scheduled race day:';
  return `${days} day${days === 1 ? '' : 's'} to`;
}
