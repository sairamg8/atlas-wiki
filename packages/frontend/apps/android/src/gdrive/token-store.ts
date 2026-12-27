import { registerPlugin } from '@capacitor/core';

/**
 * Native plugin (App/.../plugin/GDriveTokenPlugin.kt): keeps the Google
 * refresh token encrypted with an Android Keystore key, in the app's private
 * storage. The key never leaves the Keystore.
 */
export interface GDriveTokenPlugin {
  save(options: { email: string | null; token: string }): Promise<void>;
  load(): Promise<{ email?: string | null; token?: string | null }>;
  clear(): Promise<void>;
  /** Id of this install. Android never copies it to another phone. */
  installId(): Promise<{ id: string }>;
}

export const GDriveToken = registerPlugin<GDriveTokenPlugin>('GDriveToken');
