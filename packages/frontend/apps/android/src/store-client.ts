import { getWorkerUrl } from '@affine/env/worker';
import { serveAuthRequests } from '@affine/mobile-shared/auth/channel';
import { StoreManagerClient } from '@affine/nbstore/worker/client';
import { OpClient } from '@toeverything/infra/op';
import { AsyncCall } from 'async-call-rpc';

import { androidGDriveAccount } from './gdrive/account';
import { getDeviceId } from './gdrive/config';
import { NbStoreNativeDBApis } from './plugins/nbstore';
import { authRequestProvider } from './proxy';

/**
 * The nbstore worker, wired to the native SQLite plugin (Rust, through
 * Capacitor) over a MessageChannel. Moved out of app.tsx unchanged.
 */
export function createStoreManagerClient() {
  const worker = new Worker(getWorkerUrl('nbstore'));
  const { port1: nativeDBApiChannelServer, port2: nativeDBApiChannelClient } =
    new MessageChannel();
  AsyncCall<typeof NbStoreNativeDBApis>(NbStoreNativeDBApis, {
    channel: {
      on(listener) {
        const f = (e: MessageEvent<any>) => {
          listener(e.data);
        };
        nativeDBApiChannelServer.addEventListener('message', f);
        return () => {
          nativeDBApiChannelServer.removeEventListener('message', f);
        };
      },
      send(data) {
        nativeDBApiChannelServer.postMessage(data);
      },
    },
    log: false,
  });
  nativeDBApiChannelServer.start();
  worker.postMessage(
    {
      type: 'native-db-api-channel',
      port: nativeDBApiChannelClient,
    },
    [nativeDBApiChannelClient]
  );
  const { port1: authTokenChannelServer, port2: authTokenChannelClient } =
    new MessageChannel();
  serveAuthRequests(authTokenChannelServer, authRequestProvider);
  worker.postMessage(
    { type: 'auth-access-token-channel', port: authTokenChannelClient },
    [authTokenChannelClient]
  );

  // Drive sync runs in the worker; the Google token lives in the page.
  const { port1: gdriveServer, port2: gdriveClient } = new MessageChannel();
  AsyncCall(
    {
      getAccessToken: (force?: boolean) =>
        androidGDriveAccount.getAccessToken(force),
      getDeviceId,
    },
    { channel: portChannel(gdriveServer), log: false }
  );
  gdriveServer.start();
  worker.postMessage({ type: 'gdrive-api-channel' }, [gdriveClient]);
  const updateVisibility = () =>
    worker.postMessage({ type: 'gdrive-visibility', hidden: document.hidden });
  document.addEventListener('visibilitychange', updateVisibility);
  updateVisibility();
  // NetworkWatcher.kt reports a usable network; the WebView's own `online`
  // event never fires on Android but is kept for other WebViews.
  const reportOnline = () =>
    worker.postMessage({ type: 'gdrive-network-online' });
  window.addEventListener('atlasnetworkonline', reportOnline);
  window.addEventListener('online', reportOnline);

  const nativeMergeUpdates = NbStoreNativeDBApis.mergeUpdates;
  return {
    worker,
    client: new StoreManagerClient(new OpClient(worker), {
      mergeUpdates: nativeMergeUpdates
        ? updates =>
            updates.length === 1 ? updates[0] : nativeMergeUpdates(updates)
        : undefined,
    }),
  };
}

function portChannel(port: MessagePort) {
  return {
    on(listener: (data: unknown) => void) {
      const f = (e: MessageEvent) => listener(e.data);
      port.addEventListener('message', f);
      return () => port.removeEventListener('message', f);
    },
    send(data: unknown) {
      port.postMessage(data);
    },
  };
}
