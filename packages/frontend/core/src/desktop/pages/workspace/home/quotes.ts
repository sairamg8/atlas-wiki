import { MORE_QUOTES } from './quotes-more';

/** Short public-domain quotes for the empty "home" screen. */
export const QUOTES: ReadonlyArray<{ text: string; author: string }> = [
  { text: 'Well begun is half done.', author: 'Aristotle' },
  {
    text: 'It does not matter how slowly you go as long as you do not stop.',
    author: 'Confucius',
  },
  {
    text: 'The secret of getting ahead is getting started.',
    author: 'Mark Twain',
  },
  { text: 'Knowledge is power.', author: 'Francis Bacon' },
  {
    text: 'We are what we repeatedly do.',
    author: 'Will Durant, after Aristotle',
  },
  {
    text: 'An investment in knowledge pays the best interest.',
    author: 'Benjamin Franklin',
  },
  {
    text: 'Simplicity is the ultimate sophistication.',
    author: 'Leonardo da Vinci',
  },
  ...MORE_QUOTES,
];

export function randomQuoteIndex(exclude?: number) {
  if (QUOTES.length < 2) return 0;
  let i = Math.floor(Math.random() * QUOTES.length);
  if (i === exclude) i = (i + 1) % QUOTES.length;
  return i;
}
