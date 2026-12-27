import './setup-worker';

import { MessagePortAuthProvider } from '@affine/mobile-shared/auth/channel';
import { installAuthRequestProxy } from '@affine/mobile-shared/auth/request';
import { broadcastChannelStorages } from '@affine/nbstore/broadcast-channel';
import {
  cloudStorages,
  configureSocketAuthMethod,
} from '@affine/nbstore/cloud';
import { bindGDriveApis, gdriveStorages } from '@affine/nbstore/gdrive';
import { idbStoragesIndexerOnly } from '@affine/nbstore/idb';
import {
  bindNativeDBApis,
  getNativeMergeUpdates,
  type NativeDBApis,
  sqliteStorages,
} from '@affine/nbstore/sqlite';
import {
  StoreManagerConsumer,
  type WorkerManagerOps,
} from '@affine/nbstore/worker/consumer';
import { type MessageCommunicapable, OpConsumer } from '@toeverything/infra/op';
import { AsyncCall } from 'async-call-rpc';
import { BehaviorSubject, Subject } from 'rxjs';

const hidden$ = new BehaviorSubject(false);
const online$ = new Subject<void>();
const authProvider = new MessagePortAuthProvider();
installAuthRequestProxy(authProvider);

configureSocketAuthMethod((endpoint, cb) => {
  authProvider
    .getValidAccessToken(endpoint)
    .then(token => cb(token ? { token, tokenType: 'jwt' } : {}))
    .catch(() => cb({ error: 'AUTH_SESSION_TEMPORARILY_UNAVAILABLE' }));
});

globalThis.addEventListener('message', e => {
  if (e.data.type === 'gdrive-visibility') {
    hidden$.next(e.data.hidden);
    return;
  }
  if (e.data.type === 'gdrive-network-online') {
    online$.next();
    return;
  }
  if (e.data.type === 'auth-access-token-channel') {
    authProvider.setPort(e.ports[0] as MessagePort);
    return;
  }

  if (e.data.type === 'gdrive-api-channel') {
    const port = e.ports[0] as MessagePort;
    const rpc = AsyncCall<{
      getAccessToken(force?: boolean): Promise<string>;
      getDeviceId(): Promise<string>;
    }>(
      {},
      {
        channel: {
          on(listener) {
            const f = (ev: MessageEvent<any>) => listener(ev.data);
            port.addEventListener('message', f);
            return () => port.removeEventListener('message', f);
          },
          send(data) {
            port.postMessage(data);
          },
        },
      }
    );
    bindGDriveApis({
      hidden$,
      // Every poll wakes the phone's radio. The app polls at once when it is
      // opened, so nobody sees the difference.
      hiddenPollMs: 10 * 60_000,
      online$,
      getAccessToken: force => rpc.getAccessToken(force),
      getDeviceId: () => rpc.getDeviceId(),
    });
    port.start();
    return;
  }

  if (e.data.type === 'native-db-api-channel') {
    const port = e.ports[0] as MessagePort;
    const rpc = AsyncCall<NativeDBApis>(
      {},
      {
        channel: {
          on(listener) {
            const f = (e: MessageEvent<any>) => {
              listener(e.data);
            };
            port.addEventListener('message', f);
            return () => {
              port.removeEventListener('message', f);
            };
          },
          send(data) {
            port.postMessage(data);
          },
        },
      }
    );
    bindNativeDBApis(rpc);
    port.start();
  }
});

const consumer = new OpConsumer<WorkerManagerOps>(
  globalThis as MessageCommunicapable
);

const storeManager = new StoreManagerConsumer(
  [
    ...idbStoragesIndexerOnly,
    ...sqliteStorages,
    ...broadcastChannelStorages,
    ...cloudStorages,
    ...gdriveStorages,
  ],
  {
    mergeUpdates: updates => {
      if (updates.length === 1) {
        return updates[0];
      }
      const nativeMerge = getNativeMergeUpdates();
      if (!nativeMerge) {
        throw new Error('Native mergeUpdates is not bound');
      }
      return nativeMerge(updates);
    },
  }
);

storeManager.bindConsumer(consumer);
