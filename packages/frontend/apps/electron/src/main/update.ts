import { app, dialog, shell } from 'electron';

import { logger } from './logger';
import { newerRelease } from './release-version';

const repo = 'sairamg8/atlas-wiki';

export async function checkForUpdate() {
  if (!app.isPackaged || !['linux', 'win32'].includes(process.platform)) return;
  try {
    const response = await fetch(
      `https://api.github.com/repos/${repo}/releases/latest`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!response.ok) throw new Error(`GitHub HTTP ${response.status}`);
    const release = (await response.json()) as {
      tag_name?: unknown;
      draft?: boolean;
      prerelease?: boolean;
    };
    if (release.draft || release.prerelease) return;
    const current = app.getVersion();
    const version = newerRelease(current, release.tag_name);
    if (!version) return;

    const asset =
      process.platform === 'win32'
        ? `Atlas-Wiki-${version}-windows-x64.exe`
        : process.env.APPIMAGE
          ? `Atlas-Wiki-${version}-linux-x64.AppImage`
          : undefined;
    const { response: choice } = await dialog.showMessageBox({
      type: 'info',
      title: 'Atlas Wiki update',
      message: `Update Atlas Wiki from ${current} to ${version}?`,
      detail: asset
        ? 'Your browser will download the update. Open the downloaded file to finish.'
        : 'Choose your Linux package on GitHub, then install it to finish.',
      buttons: [asset ? 'Download update' : 'Choose package', 'Later'],
      cancelId: 1,
      defaultId: 0,
    });
    if (choice !== 0) return;
    const path = asset ? `download/v${version}/${asset}` : `tag/v${version}`;
    await shell
      .openExternal(`https://github.com/${repo}/releases/${path}`)
      .catch(error => dialog.showErrorBox('Cannot open update', String(error)));
  } catch (error) {
    logger.warn('Atlas Wiki update check failed', error);
  }
}
