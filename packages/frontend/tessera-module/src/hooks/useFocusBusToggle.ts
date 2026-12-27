import { useEffect, type MutableRefObject } from 'react';
import { atlasBus } from '@atlas/shared';
import type { ActiveFocusState, TesseraItem } from '@tessera/core';

/**
 * Lets the shell (the sidebar focus timer) pause / resume the running focus through Todos' own
 * handler while Todos is mounted, so sounds, WIP status, alarms and sync stay in one place.
 * Starting focus on the item that already has it is the existing pause / resume / overtime toggle.
 */
export function useFocusBusToggle(
  startFocusRef: MutableRefObject<
    (itemOrId: string | TesseraItem) => Promise<void>
  >,
  activeFocusRef: MutableRefObject<ActiveFocusState | null>
): void {
  useEffect(() => {
    return atlasBus.registerTesseraActions({
      toggleFocus: () => {
        const itemId = activeFocusRef.current?.itemId;
        if (itemId) void startFocusRef.current(itemId);
      },
    });
  }, [startFocusRef, activeFocusRef]);
}
