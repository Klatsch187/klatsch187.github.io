/** The 11 characters a film is known by, from any address YouTube hands out. Null if it is none. */
export const youtubeId = (url) =>
  String(url).match(/^(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})(?![\w-])/)?.[1] ?? null;

/** Shorts are filmed upright. */
export const isTall = (url) => /\/shorts\//.test(url);

/** "6:51" stays, 411 seconds become "6:51": YAML may read a time without quotes as a number. */
export const filmLength = (value) => (typeof value === 'number' ? `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}` : value);
