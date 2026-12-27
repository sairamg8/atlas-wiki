import { useEffect, type MutableRefObject } from 'react';
import {
  chosenDate,
  type TesseraItem,
  type TesseraSnapshot,
} from '@tessera/core';

import { consumeReminderActions } from '../services/native/taskReminderBridge';
import { useLatest } from './useLatest';

/**
 * "Done" and "Snooze" pressed on a todo's Android notification. The phone stops or delays the
 * alert at once, even with the app closed, and keeps the press until this hook applies it to the
 * todo. Lives in TodosProvider, so it works on every screen.
 */
export function useReminderActions(params: {
  storageHydrated: boolean;
  snapshotRef: MutableRefObject<TesseraSnapshot>;
  updateItem: (
    id: string,
    patch: Partial<TesseraItem>,
    alertDate?: string
  ) => void;
}) {
  const { storageHydrated, snapshotRef } = params;
  const updateItemRef = useLatest(params.updateItem);

  useEffect(() => {
    if (!storageHydrated) return;
    const apply = () => {
      const presses = consumeReminderActions().map(({ id, ...press }) => {
        const [itemId, date] = id.split('|') as [string, string];
        return { ...press, itemId, date };
      });
      for (const itemId of new Set(presses.map(press => press.itemId))) {
        const item = snapshotRef.current.items.find(it => it.id === itemId);
        if (!item || item.deletedAt || item.status === 'done') continue;
        // Older alerts: the todo was completed or moved since.
        const open = presses.filter(
          press =>
            press.itemId === itemId && press.date >= (chosenDate(item) ?? '')
        );
        // One update per todo. Done also answers the alerts before it, in whatever order they
        // were pressed.
        const done = open
          .filter(press => press.action === 'done')
          .reduce((date, press) => (press.date > date ? press.date : date), '');
        const snooze = open
          .filter(press => press.action === 'snooze' && press.date > done)
          .at(-1);
        const patch = snooze ? { snoozedUntil: snooze.untilMs } : {};
        if (done)
          updateItemRef.current(itemId, { ...patch, status: 'done' }, done);
        else if (snooze) updateItemRef.current(itemId, patch);
      }
    };
    apply();
    const win = window as unknown as {
      __tesseraCheckReminderActions?: () => void;
    };
    win.__tesseraCheckReminderActions = apply;
    return () => {
      delete win.__tesseraCheckReminderActions;
    };
  }, [snapshotRef, storageHydrated, updateItemRef]);
}
