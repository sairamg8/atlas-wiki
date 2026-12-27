import type { GoogleClientConfig } from '@affine/nbstore/gdrive-oauth';

import { GDriveToken } from './token-store';

/**
 * Baked in at bundle time from ATLAS_GOOGLE_CLIENT_ID/SECRET (env or the
 * git-ignored .env.local), see tools/cli/src/rspack-shared/atlas-env.ts.
 * Same "TVs and Limited Input" client as the desktop app.
 */
declare const __ATLAS_GOOGLE_CLIENT_ID__: string;
declare const __ATLAS_GOOGLE_CLIENT_SECRET__: string;

export function getGoogleClientConfig(): GoogleClientConfig | null {
  let clientId = '';
  let clientSecret = '';
  try {
    clientId = __ATLAS_GOOGLE_CLIENT_ID__;
    clientSecret = __ATLAS_GOOGLE_CLIENT_SECRET__;
  } catch {
    // Not defined: a build without the client.
  }
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

const DEVICE_ID_KEY = 'atlas:gdrive-device-id';
const INSTALL_ID_KEY = 'atlas:gdrive-install-id';

/**
 * Stable id of this install; tags the update files this device writes.
 *
 * Android copies localStorage to a new phone (backup or phone-to-phone
 * transfer). Two phones with one id overwrite each other's snapshots on Drive
 * and ignore each other's edits. The native install id is never copied, so when
 * it is not the one saved with our id, this is a copy and needs its own id.
 */
export async function getDeviceId(): Promise<string> {
  const { id: installId } = await GDriveToken.installId();
  const savedInstallId = localStorage.getItem(INSTALL_ID_KEY);
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id || (savedInstallId && savedInstallId !== installId)) {
    id = `android-${crypto.randomUUID()}`;
    // A full storage keeps no new id. The one of the install stays the same.
    if (!save(DEVICE_ID_KEY, id)) return `android-${installId}`;
  }
  if (savedInstallId !== installId) save(INSTALL_ID_KEY, installId);
  return id;
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
