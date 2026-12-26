/**
 * Digits that roll to their new value, like an odometer.
 *
 * Based on beUI's NumberTicker (https://beui.dev,
 * https://github.com/starc007/ui-components), Copyright (c) 2026 Saurabh
 * Chauhan, MIT License, see THIRD_PARTY.md. Changed: plain JavaScript, and the
 * rolling itself is a CSS transition (see .roll in global.css).
 */
export function rollingNumber(root) {
  const spoken = document.createElement('span');
  spoken.className = 'visually-hidden';
  const board = document.createElement('span');
  board.className = 'roll';
  board.setAttribute('aria-hidden', 'true');
  root.replaceChildren(spoken, board);
  // Keyed from the right, so the seconds stay the seconds when a digit is added in front.
  let cells = [];

  const digit = () => {
    const cell = document.createElement('span');
    cell.className = 'roll__digit';
    cell.innerHTML = `<span class="roll__column">${Array.from({ length: 10 }, (_, n) => `<span>${n}</span>`).join('')}</span>`;
    return cell;
  };

  return (text) => {
    spoken.textContent = text;
    const letters = [...text].reverse();
    const next = letters.map((letter, i) => {
      const isDigit = /\d/.test(letter);
      let cell = cells[i];
      if (!cell || cell.dataset.kind !== String(isDigit)) {
        cell = isDigit ? digit() : document.createElement('span');
        cell.dataset.kind = String(isDigit);
      }
      if (isDigit) cell.firstChild.style.transform = `translateY(${-letter * 10}%)`;
      else cell.textContent = letter;
      return cell;
    });
    if (next.length !== cells.length || next.some((c, i) => c !== cells[i])) board.replaceChildren(...[...next].reverse());
    cells = next;
  };
}
