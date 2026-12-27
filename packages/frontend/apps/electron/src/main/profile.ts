import { existsSync } from 'node:fs';
import path from 'node:path';

import { app } from 'electron';

// The data folder and the keyring entry that encrypts the Google sign-in both
// follow the app name, which was TesseraAtlas up to version 1.0.2. A computer
// with that folder keeps using it: the update finds everything, and an older
// version can be installed again. Import this file before anything else in the
// main process, because other modules read `userData` while they load.
const folder = (name: string) => path.join(app.getPath('appData'), name);
const oldName = app.name.replace('AtlasWiki', 'TesseraAtlas');
if (!existsSync(folder(app.name)) && existsSync(folder(oldName)))
  app.setName(oldName);
app.setPath('userData', folder(app.name));
app.setPath('sessionData', folder(app.name));

// The keyring entry is chosen before the app is ready. From here on the name is
// only what people see in menus and notifications.
app
  .whenReady()
  .then(() => app.setName('Atlas Wiki'))
  .catch(console.error);
