import './profile';

import { rm } from 'node:fs/promises';
import path from 'node:path';

import { app, protocol } from 'electron';

import { createApplicationMenu } from './application-menu/create';
import { isAppQuitting } from './cleanup';
import { buildType, isDev, overrideSession } from './config';
import { setupDeepLink } from './deep-link';
import { registerEvents } from './events';
import { initGDriveAccount } from './gdrive';
import { registerHandlers } from './handlers';
import { logger } from './logger';
import { registerProtocol } from './protocol';
import { setupRecordingFeature } from './recording/feature';
import { ensureSecureLinuxPasswordStore } from './secure-storage';
import { registerSecurityRestrictions } from './security-restrictions';
import { restoreTaskReminders } from './tessera-focus';
import { setupTrayState } from './tray';
import { checkForUpdate } from './update';
import { launch } from './windows-manager/launcher';

app.enableSandbox();

ensureSecureLinuxPasswordStore();

if (isDev) {
  // In electron the dev server will be resolved to 0.0.0.0, but it
  // might be blocked by electron.
  // See https://github.com/webpack/webpack-dev-server/pull/384
  app.commandLine.appendSwitch('host-resolver-rules', 'MAP 0.0.0.0 127.0.0.1');
}
// https://github.com/electron/electron/issues/43556
// // `CalculateNativeWinOcclusion` - Disable native window occlusion tracker (https://groups.google.com/a/chromium.org/g/embedder-dev/c/ZF3uHHyWLKw/m/VDN2hDXMAAAJ)
const disabledFeatures = [
  'PlzDedicatedWorker',
  'CalculateNativeWinOcclusion',
  // Disable Chrome autofill and password save prompts
  'AutofillServerCommunication',
  'AutofillProfileCleanup',
  'AutofillAddressProfileSavePrompt',
  'AutofillPaymentCards',
  'AutofillEnableAccountWalletStorage',
  'SavePasswordBubble',
].join(',');
app.commandLine.appendSwitch('disable-features', disabledFeatures);
app.commandLine.appendSwitch('disable-blink-features', 'Autofill');

// Following features are enabled from the runtime:
// `DocumentPolicyIncludeJSCallStacksInCrashReports` - https://www.electronjs.org/docs/latest/api/web-frame-main#framecollectjavascriptcallstack-experimental
// `EarlyEstablishGpuChannel` - Refs https://issues.chromium.org/issues/40208065
// `EstablishGpuChannelAsync` - Refs https://issues.chromium.org/issues/40208065
const enabledFeatures = [
  'DocumentPolicyIncludeJSCallStacksInCrashReports',
  'EarlyEstablishGpuChannel',
  'EstablishGpuChannelAsync',
].join(',');
app.commandLine.appendSwitch('enable-features', enabledFeatures);
const enabledBlinkFeatures = ['CSSTextAutoSpace', 'WebCodecs'].join(',');
app.commandLine.appendSwitch('enable-blink-features', enabledBlinkFeatures);
app.commandLine.appendSwitch('force-color-profile', 'srgb');

// use the same data for internal & beta for testing
if (overrideSession) {
  const appName = buildType === 'stable' ? 'AFFiNE' : `AFFiNE-${buildType}`;
  const userDataPath = path.join(app.getPath('appData'), appName);
  app.setPath('userData', userDataPath);
  app.setPath('sessionData', userDataPath);
}

// oxlint-disable-next-line typescript/no-var-requires
if (require('electron-squirrel-startup')) app.quit();

/**
 * Prevent multiple instances
 */
const isSingleInstance = app.requestSingleInstanceLock();
if (!isSingleInstance) {
  logger.info(
    'Another instance is running or responding deep link, exiting...'
  );
  app.quit();
  process.exit(0);
}

/**
 * Shout down background process if all windows was closed
 */
app.on('window-all-closed', () => {
  if (!isAppQuitting()) app.quit();
});

/**
 * @see https://www.electronjs.org/docs/latest/api/app#event-activate-macos Event: 'activate'
 */
app.on('activate', () => {
  if (app.isReady()) {
    launch().catch(e => console.error('Failed launch:', e));
  }
});

setupDeepLink(app);
registerSecurityRestrictions();

/**
 * Create app window when background process will be ready
 */
app
  .whenReady()
  .then(registerProtocol)
  .then(registerHandlers)
  .then(registerEvents)
  .then(initGDriveAccount)
  .then(launch)
  .then(() => {
    checkForUpdate().catch(error => logger.warn(error));
  })
  .then(createApplicationMenu)
  .then(setupRecordingFeature)
  .then(setupTrayState)
  .then(restoreTaskReminders)
  // Packages that versions with an updater left behind.
  .then(() =>
    rm(path.join(app.getPath('userData'), 'updates'), {
      recursive: true,
      force: true,
    })
  )
  .catch(e => console.error('Failed create window:', e));

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'assets',
    privileges: {
      secure: true,
      corsEnabled: true,
      supportFetchAPI: true,
      standard: true,
      stream: true,
    },
  },
]);
