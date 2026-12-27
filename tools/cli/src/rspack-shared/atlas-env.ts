import { existsSync, readFileSync } from 'node:fs';

import { ProjectRoot } from '@affine-tools/utils/path';

/**
 * Atlas: read a build secret from the environment, else from the
 * git-ignored `.env.local` at the repo root. Same rule as the Electron
 * build (apps/electron/scripts/common.ts).
 */
export function readAtlasEnv(key: string): string {
  if (process.env[key]) return process.env[key] as string;
  const file = ProjectRoot.join('.env.local').value;
  if (!existsSync(file)) return '';
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && m[1] === key) return m[2].replace(/^['"]|['"]$/g, '');
  }
  return '';
}

/**
 * Google OAuth client for Drive sync, baked into the Android bundle only
 * (Electron reads it in its main process; the web build never gets it).
 */
export function atlasGoogleDefines(
  buildConfig: BUILD_CONFIG_TYPE
): Record<string, string> {
  if (buildConfig.distribution !== 'android') return {};
  return {
    __ATLAS_GOOGLE_CLIENT_ID__: JSON.stringify(
      readAtlasEnv('ATLAS_GOOGLE_CLIENT_ID')
    ),
    __ATLAS_GOOGLE_CLIENT_SECRET__: JSON.stringify(
      readAtlasEnv('ATLAS_GOOGLE_CLIENT_SECRET')
    ),
  };
}
