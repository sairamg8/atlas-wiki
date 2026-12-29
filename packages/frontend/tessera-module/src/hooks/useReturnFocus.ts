import { useEffect, useRef } from 'react';

/** After a window closes, the keyboard is back where it was before. */
export function useReturnFocus(open: boolean) {
  const opener = useRef<Element | null>(null);
  // While rendering: an `autoFocus` field has the focus before any effect runs.
  if (!open) opener.current = null;
  else opener.current ??= document.activeElement;
  useEffect(() => {
    if (!open) return;
    const from = opener.current;
    return () => {
      const lost = document.activeElement === document.body;
      if (lost && from instanceof HTMLElement && from.isConnected) from.focus();
    };
  }, [open]);
}
