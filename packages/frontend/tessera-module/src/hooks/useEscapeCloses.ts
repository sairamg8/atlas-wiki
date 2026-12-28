import { useEffect } from 'react';
import { useLatest } from './useLatest';

/** Escape closes an open menu, and not the editor behind it as well. */
export function useEscapeCloses(open: boolean, close: () => void) {
  const closeRef = useLatest(close);
  useEffect(() => {
    if (!open) return;
    // Before the shortcuts of Todos.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.stopPropagation();
      closeRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, closeRef]);
}
