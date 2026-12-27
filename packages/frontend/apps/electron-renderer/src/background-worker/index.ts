import '@affine/core/bootstrap/electron';

import { apis, events } from '@affine/electron-api';
import { broadcastChannelStorages } from '@affine/nbstore/broadcast-channel';
import {
  cloudStorages,
  configureSocketAuthMethod,
} from '@affine/nbstore/cloud';
import { bindDiskSyncApis, diskStorages } from '@affine/nbstore/disk';
import { bindGDriveApis, gdriveStorages } from '@affine/nbstore/gdrive';
import {
  bindNativeDBApis,
  getNativeMergeUpdates,
  sqliteStorages,
} from '@affine/nbstore/sqlite';
import {
  bindNativeDBV1Apis,
  sqliteV1Storages,
} from '@affine/nbstore/sqlite/v1';
import {
  StoreManagerConsumer,
  type WorkerManagerOps,
} from '@affine/nbstore/worker/consumer';
import { OpConsumer } from '@toeverything/infra/op';

import { createDiskSyncApis } from './disk-sync-bridge';

// oxlint-disable-next-line no-non-null-assertion
bindNativeDBApis(apis!.nbstore);
// oxlint-disable-next-line no-non-null-assertion
bindNativeDBV1Apis(apis!.db);
// oxlint-disable-next-line no-non-null-assertion
bindDiskSyncApis(createDiskSyncApis(apis!.diskSync, events!.diskSync));
// This worker window is never shown; poll at the rate of the app's windows.
const gdriveHidden$ = (() => {
  const listeners = new Set<(hidden: boolean) => void>();
  const signal = {
    value: false,
    subscribe(fn: (hidden: boolean) => void) {
      listeners.add(fn);
      fn(signal.value);
      return { unsubscribe: () => void listeners.delete(fn) };
    },
  };
  // oxlint-disable-next-line no-non-null-assertion
  events!.gdrive.onAppHiddenChanged((hidden: boolean) => {
    if (hidden === signal.value) return;
    signal.value = hidden;
    listeners.forEach(fn => fn(hidden));
  });
  return signal;
})();
bindGDriveApis({
  hidden$: gdriveHidden$,
  // oxlint-disable-next-line no-non-null-assertion
  getAccessToken: forceRefresh => apis!.gdrive.getAccessToken(forceRefresh),
  // oxlint-disable-next-line no-non-null-assertion
  getDeviceId: () => apis!.gdrive.getDeviceId(),
});
configureSocketAuthMethod((endpoint, cb) => {
  // oxlint-disable-next-line no-non-null-assertion
  apis!.auth
    .getValidAccessToken(endpoint)
    .then(({ token }: { token?: string | null }) => {
      cb(token ? { token, tokenType: 'jwt' } : {});
    })
    .catch(() => cb({ error: 'AUTH_SESSION_TEMPORARILY_UNAVAILABLE' }));
});

const nativeMergeUpdates = getNativeMergeUpdates();

const storeManager = new StoreManagerConsumer(
  [
    ...sqliteStorages,
    ...sqliteV1Storages,
    ...diskStorages,
    ...gdriveStorages,
    ...broadcastChannelStorages,
    ...cloudStorages,
  ],
  {
    mergeUpdates: nativeMergeUpdates
      ? updates =>
          updates.length === 1 ? updates[0] : nativeMergeUpdates(updates)
      : undefined,
  }
);

window.addEventListener('message', ev => {
  if (ev.data.type === 'electron:worker-connect') {
    const port = ev.ports[0];

    const consumer = new OpConsumer<WorkerManagerOps>(port);
    storeManager.bindConsumer(consumer);
  }
});
