import { useEffect, useRef } from 'react';
import type { ActiveFocusState, TesseraSnapshot } from '@tessera/core';
import { atlasBus } from '@atlas/shared';
import { idbGetBlob } from '../services/idbStore';
import { exportBackupFile } from '../services/storage';

interface TodosBackupExportProps {
  snapshot: TesseraSnapshot;
  activeFocusUpdatedAtRef: { current: number };
  activeFocus: ActiveFocusState | null;
}

/** Todos JSON backup: file name stamped with local time. */
export function todosBackupFileName(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `atlas-wiki-todos-${stamp}.json`;
}

/**
 * Registers the Todos JSON export on the shared bus for Global Settings › Backup (import goes
 * through `atlasBus.restoreTessera`). Renders nothing. Was SettingsPanel, which also rendered the
 * Todos settings view; those settings now live in Global Settings › Todos (TodosGlobalSettings).
 */
export function TodosBackupExport({
  snapshot,
  activeFocusUpdatedAtRef,
  activeFocus,
}: TodosBackupExportProps) {
  const latest = useRef({ snapshot, activeFocus });
  latest.current = { snapshot, activeFocus };

  useEffect(() => {
    return atlasBus.registerTesseraActions({
      exportBackup: async () => {
        const { snapshot: snap, activeFocus: focus } = latest.current;
        const blobs: Record<string, string> = {};
        const seenHashes = new Set<string>();
        for (const item of snap.items) {
          for (const att of item.attachments ?? []) {
            if (!att.blobHash || seenHashes.has(att.blobHash) || att.dataUrl)
              continue;
            seenHashes.add(att.blobHash);
            const dataUrl = await idbGetBlob(att.blobHash);
            if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) {
              blobs[att.blobHash] = dataUrl;
            }
          }
        }
        const json = JSON.stringify(
          {
            ...snap,
            activeFocus: focus,
            activeFocusUpdatedAt:
              activeFocusUpdatedAtRef.current || snap.activeFocusUpdatedAt,
            ...(Object.keys(blobs).length > 0 ? { blobs } : {}),
          },
          null,
          2
        );
        return (await exportBackupFile(todosBackupFileName(), json)) ?? null;
      },
    });
  }, [activeFocusUpdatedAtRef]);

  return null;
}
