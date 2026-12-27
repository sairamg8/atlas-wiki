import { observeResize } from '@affine/component';
import { useCallback, useRef, useState } from 'react';

/** Whether an element is narrower than `width`: the sidebar and split views count, not the window. */
export function useNarrow(width: number) {
  const [narrow, setNarrow] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  const ref = useCallback(
    (element: HTMLElement | null) => {
      stop.current?.();
      stop.current = null;
      if (!element) return;
      const check = () => setNarrow(element.clientWidth < width);
      // At once, so that a phone never shows the table first.
      check();
      stop.current = observeResize(element, check);
    },
    [width]
  );
  return [ref, narrow] as const;
}
