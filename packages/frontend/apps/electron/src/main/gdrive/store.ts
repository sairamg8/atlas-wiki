import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import { app, safeStorage } from 'electron';

import { logger } from '../logger';

/**
 * `<userData>/gdrive-account.json`: the device id (kept across sign-outs) and
 * the Google account. The refresh token is encrypted with the OS keyring
 * (safeStorage) when one is available; otherwise it is stored as plain text
 * and the UI says so.
 */
export interface StoredAccount {
  email: string | null;
  refreshToken: string;
  /** false = refresh token stored as plain text (no OS keyring). */
  encrypted: boolean;
}

interface StoreFile {
  deviceId?: string;
  account?: { email: string | null; token: string; encrypted: boolean };
}

const filePath = () =>
  path.join(app.getPath('userData'), 'gdrive-account.json');
let queue: Promise<unknown> = Promise.resolve();

export function keyringAvailable() {
  return (
    safeStorage.isEncryptionAvailable() &&
    (process.platform !== 'linux' ||
      safeStorage.getSelectedStorageBackend() !== 'basic_text')
  );
}

async function read(): Promise<StoreFile> {
  try {
    const value = JSON.parse(await fs.readFile(filePath(), 'utf8'));
    return value && typeof value === 'object' ? value : {};
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.error('gdrive: failed to read account file', error);
    }
    return {};
  }
}

function mutate<T>(fn: (data: StoreFile) => T): Promise<T> {
  const op = queue.then(async () => {
    const data = await read();
    const result = fn(data);
    const tmp = `${filePath()}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
    await fs.rename(tmp, filePath());
    return result;
  });
  queue = op.catch(() => {});
  return op;
}

export async function getDeviceId(): Promise<string> {
  const data = await read();
  if (data.deviceId) return data.deviceId;
  return mutate(d => (d.deviceId ??= randomUUID().slice(0, 13)));
}

/** Throws when there is an account but the keyring does not decrypt it. */
export async function loadAccount(): Promise<StoredAccount | null> {
  const { account } = await read();
  if (!account?.token) return null;
  if (!account.encrypted) {
    return {
      email: account.email,
      refreshToken: account.token,
      encrypted: false,
    };
  }
  try {
    const refreshToken = safeStorage.decryptString(
      Buffer.from(account.token, 'base64')
    );
    return { email: account.email, refreshToken, encrypted: true };
  } catch (error) {
    logger.error('gdrive: cannot decrypt the saved Google token', error);
    // Chromium asks the keyring once per run, so another try does not help.
    throw new Error(
      `The saved Google sign-in could not be read, because the system keyring did not open. Unlock the keyring and start Atlas Wiki again. (${error instanceof Error ? error.message : error})`
    );
  }
}

export async function saveAccount(email: string | null, refreshToken: string) {
  const encrypted = keyringAvailable();
  const token = encrypted
    ? safeStorage.encryptString(refreshToken).toString('base64')
    : refreshToken;
  await mutate(d => {
    d.account = { email, token, encrypted };
  });
  return encrypted;
}

export async function clearAccount() {
  await mutate(d => {
    delete d.account;
  });
}
