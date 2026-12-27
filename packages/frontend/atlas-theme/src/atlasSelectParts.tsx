import {
  autoUpdate,
  flip,
  offset,
  shift,
  size as limitSize,
  useFloating,
} from '@floating-ui/react-dom';
import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useEffect,
  useLayoutEffect,
} from 'react';

import type { AtlasSelectOption } from './AtlasSelect';

/** Pieces of AtlasSelect (AtlasSelect.tsx): positioning, highlight, portal host, icons. */

/** Floating menu placement below the trigger, kept inside the viewport. */
export function useAtlasSelectFloating(open: boolean, align: 'left' | 'right') {
  // The workbench can establish its own fixed positioning context. Use
  // its clipping bounds, including after rotation or a keyboard resize.
  return useFloating<HTMLButtonElement>({
    open,
    placement: align === 'right' ? 'bottom-end' : 'bottom-start',
    strategy: 'fixed',
    transform: false,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(6),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      limitSize({
        padding: 8,
        apply({ availableHeight, availableWidth, rects, elements }) {
          const width = Math.max(0, availableWidth);
          Object.assign(elements.floating.style, {
            minWidth: `${Math.min(width, Math.max(rects.reference.width, 148))}px`,
            maxWidth: `${width}px`,
            maxHeight: `${Math.max(0, Math.min(280, availableHeight))}px`,
          });
        },
      }),
    ],
  });
}

/**
 * Keyboard/mouse highlight of the open menu: reset on open or value change,
 * clamp when options change, keep the active option scrolled into view.
 * Returns moveFocus (skips disabled options).
 */
export function useAtlasSelectHighlight<T extends string>({
  open,
  value,
  options,
  activeIndex,
  setActiveIndex,
  activeOptionId,
  menuRef,
}: {
  open: boolean;
  value: T;
  options: ReadonlyArray<AtlasSelectOption<T>>;
  activeIndex: number;
  setActiveIndex: Dispatch<SetStateAction<number>>;
  activeOptionId: string | undefined;
  menuRef: RefObject<HTMLElement | null>;
}) {
  // Reset highlight only when the menu opens or the committed value changes,
  // not when callers pass inline option arrays on unrelated re-renders.
  useLayoutEffect(() => {
    if (!open) return;
    const selectedIdx = options.findIndex(
      o => o.value === value && !o.disabled
    );
    setActiveIndex(
      selectedIdx >= 0 ? selectedIdx : options.findIndex(o => !o.disabled)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, value]);

  // Clamp highlight if options shrink or the highlighted item becomes disabled.
  useLayoutEffect(() => {
    if (!open) return;
    if (
      activeIndex >= 0 &&
      (activeIndex >= options.length || options[activeIndex]?.disabled)
    ) {
      const next = options.findIndex(o => !o.disabled);
      setActiveIndex(next);
    }
  }, [open, options, activeIndex]);

  // Scroll only inside the menu listbox so parent sheets/dialogs never jump.
  useEffect(() => {
    if (!open || !activeOptionId || !menuRef.current) return;
    const menu = menuRef.current;
    const optEl = document.getElementById(activeOptionId);
    if (!optEl || !menu.contains(optEl)) return;
    const top = optEl.offsetTop;
    const bottom = top + optEl.offsetHeight;
    if (top < menu.scrollTop) {
      menu.scrollTop = top;
    } else if (bottom > menu.scrollTop + menu.clientHeight) {
      menu.scrollTop = bottom - menu.clientHeight;
    }
  }, [open, activeOptionId, menuRef]);

  const moveFocus = (delta: number) => {
    if (options.length === 0) return;
    let idx = activeIndex;
    for (let i = 0; i < options.length; i++) {
      idx = (idx + delta + options.length) % options.length;
      if (!options[idx]?.disabled) {
        setActiveIndex(idx);
        return;
      }
    }
  };

  return moveFocus;
}

/** Portal target: the nearest app scope, else the shell, else the body. */
export function findSelectPortalHost(trigger: HTMLElement | null) {
  return typeof document !== 'undefined'
    ? (trigger?.closest(
        '.atlas-scope-tessera:not(.atlas-modal-host):not(.atlas-focus-portal-host), .atlas-scope-loreweft:not(.atlas-modal-host)'
      ) ??
        trigger?.closest('.atlas-shell') ??
        document.body)
    : null;
}

export function SelectCheckIcon() {
  return (
    <svg
      className="atlas-select-check"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export function SelectChevronIcon() {
  return (
    <svg
      className="atlas-select-chevron"
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
