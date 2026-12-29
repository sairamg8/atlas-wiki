import type { ActiveFocusState, TesseraSnapshot } from '@tessera/core';

import { idbGetBlob } from './idbStore';

/** File name of a todos backup, stamped with local time. */
export function todosBackupFileName(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `atlas-wiki-todos-${stamp}.json`;
}

/** Every todo with its attachments, as the text of a backup file. */
export async function todosBackupJson(
  snapshot: TesseraSnapshot,
  activeFocus: ActiveFocusState | null,
  activeFocusUpdatedAt: number
): Promise<string> {
  const blobs: Record<string, string> = {};
  for (const item of snapshot.items) {
    for (const att of item.attachments ?? []) {
      if (!att.blobHash || blobs[att.blobHash] || att.dataUrl) continue;
      const dataUrl = await idbGetBlob(att.blobHash);
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) {
        blobs[att.blobHash] = dataUrl;
      }
    }
  }
  return JSON.stringify(
    {
      ...snapshot,
      activeFocus,
      activeFocusUpdatedAt:
        activeFocusUpdatedAt || snapshot.activeFocusUpdatedAt,
      ...(Object.keys(blobs).length > 0 ? { blobs } : {}),
    },
    null,
    2
  );
}

export type TodosBackup = Partial<TesseraSnapshot> &
  Pick<TesseraSnapshot, 'items'> & { blobs?: unknown };

/** The content of a backup file, or null when the text is not a todos backup. */
export function parseTodosBackup(json: string): TodosBackup | null {
  let parsed: Partial<TesseraSnapshot>;
  try {
    parsed = JSON.parse(json) as Partial<TesseraSnapshot>;
  } catch {
    return null;
  }
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    Array.isArray(parsed) ||
    (parsed.schemaVersion !== undefined && parsed.schemaVersion !== 1) ||
    !Array.isArray(parsed.items) ||
    !Array.isArray(parsed.workspaces)
  ) {
    return null;
  }
  const collections = [
    parsed.items,
    parsed.workspaces,
    parsed.clusters,
    parsed.tethers,
    parsed.sessions,
    parsed.whiteboards,
    parsed.boardTabs,
    parsed.deskTabs,
  ];
  for (const col of collections) {
    if (col === undefined) continue;
    if (!Array.isArray(col)) return null;
    const seen = new Set<string>();
    for (const rec of col) {
      if (
        !rec ||
        typeof rec !== 'object' ||
        Array.isArray(rec) ||
        typeof (rec as { id?: unknown }).id !== 'string' ||
        !(rec as { id: string }).id.trim() ||
        seen.has((rec as { id: string }).id)
      ) {
        return null;
      }
      seen.add((rec as { id: string }).id);
    }
  }
  return { ...parsed, items: parsed.items };
}
