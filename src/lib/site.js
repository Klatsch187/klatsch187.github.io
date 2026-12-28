/** Site sections in one place: navigation, footer and signposts read this. */
import { getCollection } from 'astro:content';
import { withBase } from './paths.js';

export const published = async (name) => getCollection(name, ({ data }) => !data.draft);

export async function sections() {
  const reviews = await published('reviews');
  return [
    { id: 'training', label: 'Road to Thun', short: 'Thun', href: withBase('/training/') },
    { id: 'travel', label: 'Trips', href: withBase('/travel/') },
    { id: 'projects', label: 'Projects', href: withBase('/projects/') },
    { id: 'games', label: 'Games', href: withBase('/games/') },
    // Appears by itself as soon as one review is published.
    ...(reviews.length ? [{ id: 'reviews', label: 'Reviews', href: withBase('/reviews/') }] : []),
    { id: 'paintings', label: 'Paintings', short: 'Art', href: withBase('/paintings/') },
    { id: 'about', label: 'About', href: withBase('/about/') },
  ];
}

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];

/** A count at the start of a sentence: 5 becomes "Five", 13 stays "13". */
export const inWords = (n) => WORDS[n] ?? String(n);
