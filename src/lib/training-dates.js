/** UTC calendar dates keep imports and generated weeks stable across machines. */
export const isoDate = (date) => new Date(date).toISOString().slice(0, 10);

export function mondayOf(date) {
  const monday = new Date(date);
  const day = monday.getUTCDay();
  monday.setUTCDate(monday.getUTCDate() + (day === 0 ? -6 : 1 - day));
  monday.setUTCHours(0, 0, 0, 0);
  return monday;
}

export function raceCountdown(date, now = new Date()) {
  const race = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(race)) return 'Race date to be confirmed:';
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((race - today) / 86400000);
  if (days < 0) return 'Scheduled race date has passed:';
  if (days === 0) return 'Today is the scheduled race day:';
  return `${days} day${days === 1 ? '' : 's'} to`;
}
