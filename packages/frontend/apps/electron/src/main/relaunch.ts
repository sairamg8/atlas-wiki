import { spawn } from 'node:child_process';

import { app } from 'electron';

import { isLinux } from '../shared/utils';

/** Starts `$1` with the other arguments as soon as the process `$0` has ended. */
const START_AFTER =
  'while kill -0 "$0" 2>/dev/null; do sleep 0.2; done; exec "$@"';

/**
 * Starts the app again after it has ended. On Linux, `app.relaunch()` takes the
 * right to use setuid programs away from the new start. The sandbox of an
 * installed app needs one on Ubuntu, and so does the mount of an AppImage.
 */
export function relaunch() {
  if (!isLinux()) return app.relaunch();
  const { APPIMAGE, APPDIR } = process.env;
  // The folder of an AppImage is gone after the end, so the file itself has to
  // start. Programs that another AppImage starts see its two variables too.
  const inAppImage =
    APPIMAGE && APPDIR && process.execPath.startsWith(`${APPDIR}/`);
  const program = inAppImage ? APPIMAGE : process.execPath;
  spawn(
    '/bin/sh',
    ['-c', START_AFTER, `${process.pid}`, program, ...process.argv.slice(1)],
    { detached: true, stdio: 'inherit' }
  ).unref();
}
