import path from 'node:path';

import fs from 'fs-extra';

// On Windows a SQLite file can stay locked for a moment after its connection
// is closed, so removing its directory needs a few retries.
export async function removeWorkspaceDir(dir: string) {
  await fs.rm(dir, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 100,
  });
}

/**
 * Creates the folder of a new workspace and fills it. A damaged source or a
 * full disk can stop that halfway: what is left would be listed as a workspace.
 */
export async function fillWorkspaceDir(
  dbPath: string,
  fill: () => Promise<unknown>
) {
  const dir = path.dirname(dbPath);
  await fs.ensureDir(dir);
  try {
    await fill();
  } catch (error) {
    await removeWorkspaceDir(dir).catch(() => {});
    throw error;
  }
}
