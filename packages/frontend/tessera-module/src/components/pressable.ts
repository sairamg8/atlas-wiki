import type { KeyboardEvent } from 'react';

/** A card that opens with a press opens with Enter and Space too. Its own buttons keep their keys. */
export const pressable = (open: () => void) => ({
  role: 'button',
  tabIndex: 0,
  onKeyDown: (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    open();
  },
});
