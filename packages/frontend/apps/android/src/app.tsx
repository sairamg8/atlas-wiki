import { AffineContext } from '@affine/core/components/context';
import { AppContainer } from '@affine/core/desktop/components/app-container';
import { router } from '@affine/core/desktop/router';
import { VirtualKeyboardProvider } from '@affine/core/mobile/modules/virtual-keyboard';
import { configureCommonModules } from '@affine/core/modules';
import {
  bindUpdateApi,
  type UpdateApi,
} from '@affine/core/modules/atlas-update';
import { registerNativePreviewHandlers } from '@affine/core/modules/code-block-preview-renderer';
import { bindGDriveAccount } from '@affine/core/modules/gdrive-account';
import { I18nProvider } from '@affine/core/modules/i18n';
import { LifecycleService } from '@affine/core/modules/lifecycle';
import {
  configureLocalStorageStateStorageImpls,
  NbstoreProvider,
} from '@affine/core/modules/storage';
import { PopupWindowProvider } from '@affine/core/modules/url';
import { ClientSchemeProvider } from '@affine/core/modules/url/providers/client-schema';
import { configureBrowserWorkbenchModule } from '@affine/core/modules/workbench';
import {
  bindNativeLocalWorkspaceDelete,
  configureBrowserWorkspaceFlavours,
} from '@affine/core/modules/workspace-engine';
import createEmotionCache from '@affine/core/utils/create-emotion-cache';
import {
  FileSaver,
  saveBlobWithFileSaver,
} from '@affine/mobile-shared/file-saver';
import { parseUniversalId } from '@affine/nbstore';
import { setTelemetryTransport } from '@affine/track';
import { registerNativeFileSaver } from '@blocksuite/affine/shared/utils';
import { registerPlugin } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { StatusBar, Style } from '@capacitor/status-bar';
import { InAppBrowser } from '@capgo/inappbrowser';
import { CacheProvider } from '@emotion/react';
import { Framework, FrameworkRoot, getCurrentStore } from '@toeverything/infra';
import { useTheme } from 'next-themes';
import { Suspense, useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';

import { installBackButton } from './back-button';
import { androidGDriveAccount } from './gdrive/account';
import { installNativeBridge } from './native-bridge';
import { AffineTheme } from './plugins/affine-theme';
import { NbStore } from './plugins/nbstore';
import { Preview } from './plugins/preview';
import { createStoreManagerClient } from './store-client';

/**
 * Atlas: Android runs the DESKTOP UI (same routes and features as the Linux
 * app), on the native SQLite storage of the Capacitor shell. AFFiNE's mobile
 * UI, cloud sign-in and AI bridges are not mounted.
 */
bindGDriveAccount(androidGDriveAccount);
bindNativeLocalWorkspaceDelete(async id => {
  const { peer, type, id: spaceId } = parseUniversalId(id);
  await NbStore.deleteSpace({ id, spaceId, spaceType: type, peer });
});
bindUpdateApi(registerPlugin<UpdateApi>('AtlasUpdate'));
const cache = createEmotionCache();
const { client: storeManagerClient } = createStoreManagerClient();
setTelemetryTransport(storeManagerClient.telemetry);
window.addEventListener('beforeunload', () => {
  storeManagerClient.dispose();
});

const framework = new Framework();
configureCommonModules(framework);
configureBrowserWorkbenchModule(framework);
configureLocalStorageStateStorageImpls(framework);
configureBrowserWorkspaceFlavours(framework);
framework.impl(NbstoreProvider, {
  realtime: storeManagerClient.realtime,
  openStore(key, options) {
    return storeManagerClient.open(key, options);
  },
});
framework.impl(PopupWindowProvider, {
  open: (url: string) => {
    InAppBrowser.open({ url }).catch(console.error);
  },
});
framework.impl(ClientSchemeProvider, {
  getClientScheme() {
    return 'affine';
  },
});
// The Android shell uses desktop routes, but touch editors still install
// the mobile keyboard toolbar. Its provider must exist before opening a note.
framework.impl(VirtualKeyboardProvider, {
  show: () => {
    Keyboard.show().catch(console.error);
  },
  hide: () => {
    // Let the current tap finish before dismissing the IME.
    setTimeout(() => {
      Keyboard.hide().catch(console.error);
    });
  },
  onChange: callback => {
    let generation = 0;
    const listeners = [
      Keyboard.addListener('keyboardWillShow', ({ keyboardHeight }) => {
        const current = ++generation;
        AffineTheme.getSystemNavBarHeight()
          .catch(() => ({ height: 0 }))
          .then(({ height }) => {
            if (current !== generation) return;
            callback({
              visible: keyboardHeight > 0,
              height: Math.max(0, keyboardHeight - height),
              // Android already resizes the WebView for the IME.
              overlaysContent: false,
            });
          })
          .catch(console.error);
      }),
      Keyboard.addListener('keyboardWillHide', () => {
        generation++;
        callback({ visible: false, height: 0 });
      }),
    ];
    return () => {
      generation++;
      for (const listener of listeners) {
        listener.then(handle => handle.remove()).catch(console.error);
      }
    };
  },
});
const frameworkProvider = framework.provider();

registerNativePreviewHandlers({
  renderMermaidSvg: request => Preview.renderMermaidSvg(request),
  renderTypstSvg: request => Preview.renderTypstSvg(request),
});
registerNativeFileSaver((blob, name) =>
  saveBlobWithFileSaver(FileSaver, blob, name)
);
installNativeBridge(frameworkProvider);
installBackButton();

window.addEventListener('focus', () => {
  frameworkProvider.get(LifecycleService).applicationFocus();
});
frameworkProvider.get(LifecycleService).applicationStart();

/** Status bar icons and the native window background follow the theme. */
const ThemeProvider = () => {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    StatusBar.setStyle({
      style:
        resolvedTheme === 'dark'
          ? Style.Dark
          : resolvedTheme === 'light'
            ? Style.Light
            : Style.Default,
    }).catch(console.error);
    AffineTheme.onThemeChanged({
      darkMode: resolvedTheme === 'dark',
    }).catch(console.error);
  }, [resolvedTheme]);
  return null;
};

export function App() {
  return (
    <Suspense fallback={<AppContainer fallback />}>
      <FrameworkRoot framework={frameworkProvider}>
        <CacheProvider value={cache}>
          <I18nProvider>
            <AffineContext store={getCurrentStore()}>
              <ThemeProvider />
              <RouterProvider router={router} />
            </AffineContext>
          </I18nProvider>
        </CacheProvider>
      </FrameworkRoot>
    </Suspense>
  );
}
