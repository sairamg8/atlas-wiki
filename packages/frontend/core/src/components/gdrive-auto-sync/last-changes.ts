import type { GDriveAccount } from '@affine/core/modules/gdrive-account';
import type {
  Workspace,
  WorkspacesService,
} from '@affine/core/modules/workspace';
import { useEffect, useRef } from 'react';
import { filter, firstValueFrom, fromEvent, race } from 'rxjs';

import { currentWorkspaceId } from './config';

/** The desktop app does not wait longer either. */
const LIMIT_MS = 10_000;

/** Resolves when everything of the workspace is in Drive, or cannot get there now. */
async function sendWorkspace({ engine }: Workspace, limit: AbortSignal) {
  const { doc, blob } = engine;
  const stop = new AbortController();
  const trouble = doc.state$
    .pipe(filter(state => state.syncRetrying || !!state.syncErrorMessage))
    .subscribe(() => stop.abort());
  try {
    await doc.waitForSynced(undefined, AbortSignal.any([limit, stop.signal]));
    await firstValueFrom(
      race(
        blob.state$.pipe(filter(files => !files.uploading)),
        fromEvent(limit, 'abort')
      )
    );
  } catch (error) {
    if (!limit.aborted && !stop.signal.aborted) throw error;
  } finally {
    trouble.unsubscribe();
  }
}

/**
 * What was written just before the app was closed still goes to Drive.
 * Otherwise the other devices would see it only after the next start here.
 */
export function useSendLastChanges(
  api: GDriveAccount | null,
  signedIn: boolean,
  isOnline: boolean,
  workspacesService: WorkspacesService,
  sendTodos: () => Promise<unknown>
) {
  const send = useRef<() => Promise<void>>(async () => {});
  send.current = async () => {
    if (!isOnline) return;
    const id = currentWorkspaceId();
    const metadata = workspacesService.list.workspaces$.value.find(
      workspace => workspace.id === id
    );
    const open = metadata && workspacesService.open({ metadata });
    try {
      await Promise.all([
        sendTodos(),
        open && sendWorkspace(open.workspace, AbortSignal.timeout(LIMIT_MS)),
      ]);
    } finally {
      open?.dispose();
    }
  };
  useEffect(
    () => (signedIn ? api?.onClosing?.(() => send.current()) : undefined),
    [api, signedIn]
  );
}
