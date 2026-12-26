# Adding a game

1. Create `src/games/<id>/game.js` that exports `mount(root)`, and `unmount()` if it has timers or listeners to clean up. It may import its own `game.css`.
2. Add one entry to [`manifest.js`](manifest.js). The `id` must match the folder name and becomes the address `/games/<id>/`.
3. Put a picture into `public/images/games/` (800 x 480, SVG works well).

That is all: the page, the card and the lazy loading come from the entry.

```js
import './game.css';
export function mount(root) { root.innerHTML = '<button>Hello</button>'; }
export function unmount() {}
```

Useful pieces:

- `createBestScore(key)` in [`best-score.js`](best-score.js) keeps the visitor's best (lower is better) and copes with blocked storage. Name the same key under `best` in the manifest and it shows up on the sign.
- `confetti(element)` in [`src/scripts/confetti.js`](../scripts/confetti.js) for a success.
- Colours, spacing and type sizes are CSS variables from [`global.css`](../styles/global.css), so a game follows day and night by itself.
