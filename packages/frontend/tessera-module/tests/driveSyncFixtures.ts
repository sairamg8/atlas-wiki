import {
  createInitialSnapshot,
  type PersistedSyncState,
  type TesseraSnapshot,
} from '@tessera/core';

/** Shared fixtures for the driveSync*.test.ts files: snapshots and a fake fetch. */

export const okJson = (data: unknown, headers?: HeadersInit) =>
  new Response(JSON.stringify(data), { status: 200, headers });

export function fixtures() {
  const base = createInitialSnapshot(1_700_000_000_000);
  const local: TesseraSnapshot = structuredClone(base);
  local.items[0] = {
    ...local.items[0],
    title: `${local.items[0].title} (local edit)`,
    updatedAt: local.updatedAt + 1,
  };
  const syncState: PersistedSyncState = {
    deviceId: 'test-device',
    localSeq: 2,
    lastSyncedSeq: 1,
    lastSyncedFileId: 'drive-file',
    lastSyncedRevId: 'rev-1',
    baseSnapshot: base,
  };
  return { base, local, syncState };
}

export function withFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>
) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
    handler(String(input), init)) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

export const listFiles = () =>
  okJson({ files: [{ id: 'drive-file', headRevisionId: 'rev-1' }] });
export const metadata = () => okJson({ headRevisionId: 'rev-1' });
