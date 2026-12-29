import { atlasBus } from '@atlas/shared';
import { attachmentState } from '../services/driveSyncBlobs';
import type { DriveSyncProgressEvent } from '../services/driveSyncTypes';
import type { DriveSyncRunner } from './driveSyncDeps';

export function reportSyncProgress(ev: DriveSyncProgressEvent) {
  atlasBus.setSyncProgress('action', {
    phase: ev.phase,
    currentItem: ev.currentItem ?? null,
    processed: ev.processed,
    total: ev.total,
  });
  if (ev.message) {
    atlasBus.appendSyncLog({
      source: 'action',
      level: ev.level ?? 'info',
      message: ev.message,
      detail: ev.detail,
    });
  }
}

/** One sync of the todos and, when they are large, of their attachments. */
export async function syncTodosAndFiles(runDriveSync: () => Promise<unknown>) {
  await runDriveSync();
  const { transfer } = attachmentState();
  if (!transfer) return;
  await transfer;
  await runDriveSync();
}

const followed = new WeakSet<Promise<void>>();

/**
 * A large attachment goes on after its sync. When it is done, one more sync
 * tells the other devices, or shows why it failed.
 */
export function followTransfer(
  runner: DriveSyncRunner,
  transfer: Promise<void>
) {
  if (followed.has(transfer)) return;
  followed.add(transfer);
  void transfer
    .then(() =>
      runner.runDriveSyncRef.current({
        silent: true,
        metadataOnlyCheck: true,
        uploadIfClean: false,
      })
    )
    .finally(() => {
      atlasBus.setSyncProgress('action', null);
      runner.deps.setSyncing(Boolean(attachmentState().transfer));
    });
}
