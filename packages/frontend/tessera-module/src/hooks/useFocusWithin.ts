import { type FocusEvent, useEffect, useRef, useState } from 'react';

/**
 * True while the focus is inside an element. When a click takes the focus away,
 * it stays true until that click is done: what closes on false could move the
 * page under the pointer, and the click would miss its target.
 */
export function useFocusWithin() {
  const [within, setWithin] = useState(false);
  const insideRef = useRef(false);
  const pressedRef = useRef(false);
  // The timer runs after the click that belongs to a press.
  const settle = () =>
    setTimeout(() => {
      if (!insideRef.current && !pressedRef.current) setWithin(false);
    });

  useEffect(() => {
    if (!within) return;
    const onDown = () => {
      pressedRef.current = true;
    };
    const onUp = () => {
      pressedRef.current = false;
      settle();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
    };
  }, [within]);

  return {
    within,
    handlers: {
      onFocus: () => {
        insideRef.current = true;
        setWithin(true);
      },
      onBlur: (e: FocusEvent<HTMLElement>) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        insideRef.current = false;
        settle();
      },
    },
  };
}
