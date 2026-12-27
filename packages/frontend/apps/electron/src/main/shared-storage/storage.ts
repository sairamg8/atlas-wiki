import path from 'node:path';

import { app, dialog } from 'electron';

import { PersistentJSONFileStorage } from './json-file';

export const globalStateStorage = new PersistentJSONFileStorage(
  path.join(app.getPath('userData'), 'global-state.json')
);

export const globalCacheStorage = new PersistentJSONFileStorage(
  path.join(app.getPath('userData'), 'global-cache.json')
);

const { unreadable } = globalStateStorage;
if (unreadable) {
  app
    .whenReady()
    .then(() =>
      dialog.showMessageBox({
        type: 'warning',
        message: 'The settings could not be read',
        detail: `Atlas Wiki starts with new settings. Your workspaces and notes are not stored there. The old settings are kept as ${unreadable.keptAs}\n\n${unreadable.error}`,
      })
    )
    .catch(console.error);
}

app.on('before-quit', () => {
  globalStateStorage.flushSync();
  globalCacheStorage.flushSync();
});
