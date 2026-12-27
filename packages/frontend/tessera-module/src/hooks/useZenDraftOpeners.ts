import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { useCallback } from 'react';
import type { TesseraItem, TesseraSnapshot } from '@tessera/core';
import { toLocalIsoDate } from '@tessera/core';
import type { DialogConfig, DialogResult } from '../components/modalTypes';
import type { ItemDraftInput } from './useItemCreation';
import { toDraftInput } from './zenDraftNormalize';

export interface ZenDraftOpenerDependencies {
  snapshotRef: MutableRefObject<TesseraSnapshot>;
  zenDirtyRef: MutableRefObject<boolean>;
  openTokenRef: MutableRefObject<number>;
  setZenTarget: Dispatch<
    SetStateAction<{
      item: TesseraItem;
      isNew: boolean;
      openToken?: number;
    } | null>
  >;
  askDialog: (config: DialogConfig) => Promise<DialogResult | null>;
  buildItemObject: (partial: ItemDraftInput) => TesseraItem;
}

/**
 * Opening the Zen editor (part of useZenDraftActions): an existing item, a
 * new draft, or an unsaved copy. Asks before discarding unsaved edits.
 */
export function useZenDraftOpeners({
  snapshotRef,
  zenDirtyRef,
  openTokenRef,
  setZenTarget,
  askDialog,
  buildItemObject,
}: ZenDraftOpenerDependencies) {
  const openItemInZen = useCallback(
    async (itemId: string) => {
      if (zenDirtyRef.current) {
        const res = await askDialog({
          title: 'Unsaved Changes',
          message: 'Discard unsaved edits in the current note?',
          confirmText: 'Discard',
          danger: true,
        });
        if (!res) return;
      }
      const found = snapshotRef.current.items.find(
        i => i.id === itemId && !i.deletedAt
      );
      if (found) {
        zenDirtyRef.current = false;
        openTokenRef.current += 1;
        setZenTarget({
          item: found,
          isNew: false,
          openToken: openTokenRef.current,
        });
      }
    },
    [askDialog, snapshotRef, zenDirtyRef]
  );

  const openNewDraftInZen = useCallback(
    async (partial: Partial<Parameters<typeof buildItemObject>[0]> = {}) => {
      if (zenDirtyRef.current) {
        const res = await askDialog({
          title: 'Unsaved Changes',
          message: 'Discard unsaved edits in the current note?',
          confirmText: 'Discard',
          danger: true,
        });
        if (!res) return;
      }
      const draft = buildItemObject({ title: '', ...partial });
      zenDirtyRef.current = false;
      openTokenRef.current += 1;
      setZenTarget({
        item: draft,
        isNew: true,
        openToken: openTokenRef.current,
      });
    },
    [askDialog, buildItemObject, zenDirtyRef]
  );

  const duplicateDraftInZen = useCallback(
    async (draft: TesseraItem) => {
      const isExistingItem = snapshotRef.current.items.some(
        it => it.id === draft.id && !it.deletedAt
      );
      if (isExistingItem && zenDirtyRef.current) {
        const ok = await askDialog({
          title: 'Discard edits on original note?',
          message:
            'Duplicating opens a new unsaved copy. Your unsaved edits on the original note will be discarded.',
          confirmText: 'Discard & Duplicate',
          danger: true,
        });
        if (!ok) return;
      }
      const copy = buildItemObject(
        toDraftInput(
          draft,
          `${draft.title || 'Untitled'} (Copy)`,
          toLocalIsoDate(Date.now())
        )
      );
      openTokenRef.current += 1;
      setZenTarget({
        item: copy,
        isNew: true,
        openToken: openTokenRef.current,
      });
    },
    [askDialog, buildItemObject, setZenTarget, snapshotRef, zenDirtyRef]
  );

  return { openItemInZen, openNewDraftInZen, duplicateDraftInZen };
}
