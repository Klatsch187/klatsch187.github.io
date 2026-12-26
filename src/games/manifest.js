/**
 * GAMES REGISTRY
 * ------------------------------------------------------------------
 * One entry per game. This is the ONLY file you edit to list a new game
 * (plus dropping its module folder in place — see src/games/README.md).
 *
 * Schema per entry:
 *   id          {string}  unique slug; MUST match the folder name in
 *                         src/games/<id>/ and becomes the URL /games/<id>/
 *   title       {string}  display name
 *   description {string}  one-line pitch shown on the card
 *   thumbnail   {string}  root-relative image path (wrapped with base at render)
 *   best        {object}  optional { key, unit }: shows the visitor's best score on the sign.
 *                         `key` is the localStorage key the game saves to.
 *
 * The route is derived as /games/<id>/ — no need to store it.
 */
export const games = [
  {
    id: 'reaction-time',
    title: 'Reaction Time',
    description: 'The trail is closed. When it opens, react as fast as you can.',
    thumbnail: '/images/games/reaction-time.svg',
    best: { key: 'rt-best-ms', unit: 'ms' },
  },
  {
    id: 'memory-match',
    title: 'Memory Match',
    description: 'Eight pairs are hiding behind sixteen trail markers. Find them in as few moves as you can.',
    thumbnail: '/images/games/memory-match.svg',
    best: { key: 'mm-best-moves', unit: 'moves' },
  },
  // Add more games here: one entry + a src/games/<id>/game.js module.
];

/** Convenience lookup by id. */
export function getGame(id) {
  return games.find((g) => g.id === id);
}
