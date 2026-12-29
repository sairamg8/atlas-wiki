import { openDB } from 'idb';

const SESSIONS = 'sessions';

const open = () =>
  openDB('gdrive-unfinished-uploads', 1, {
    upgrade: db => void db.createObjectStore(SESSIONS),
  });
let db: ReturnType<typeof open> | undefined;

async function sessions() {
  db ??= open();
  try {
    return await db;
  } catch (error) {
    db = undefined;
    throw error;
  }
}

/**
 * Addresses of unfinished uploads. They are kept on the device, so an app that
 * was closed in the middle of a large file goes on there at its next start.
 * Without them (full disk) an upload only starts from the beginning.
 */
export const unfinishedUploads = {
  async get(key: string): Promise<string | undefined> {
    return sessions()
      .then(db => db.get(SESSIONS, key))
      .catch(() => undefined);
  },
  async set(key: string, session: string) {
    await sessions()
      .then(db => db.put(SESSIONS, session, key))
      .catch(() => undefined);
  },
  async delete(key: string) {
    await sessions()
      .then(db => db.delete(SESSIONS, key))
      .catch(() => undefined);
  },
};
