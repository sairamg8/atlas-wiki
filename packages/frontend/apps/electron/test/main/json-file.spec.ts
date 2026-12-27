import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { PersistentJSONFileStorage } from '../../src/main/shared-storage/json-file';

vi.mock('../../src/main/logger', () => ({ logger: { error: vi.fn() } }));

let dir: string;
let file: string;
let storage: PersistentJSONFileStorage;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(tmpdir(), 'atlas-json-'));
  file = path.join(dir, 'state.json');
  storage = new PersistentJSONFileStorage(file);
});
afterEach(() => {
  storage.dispose();
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

const onDisk = () => JSON.parse(fs.readFileSync(file, 'utf8'));

it.each(['{"theme": "da', 'null', '[]', ''])(
  'keeps a file it cannot read: %j',
  content => {
    fs.writeFileSync(file, content);
    const broken = new PersistentJSONFileStorage(file);
    expect(broken.get('theme')).toBeUndefined();
    broken.set('theme', 'light');
    broken.dispose();
    expect(onDisk()).toEqual({ theme: 'light' });
    expect(fs.readFileSync(broken.unreadable!.keptAs, 'utf8')).toBe(content);
  }
);

/** Runs `during` while the delayed save has its file open but still empty. */
function interruptSave(during: () => void) {
  return new Promise<void>(resolve => {
    vi.spyOn(fs.promises, 'writeFile').mockImplementationOnce(
      async (target, data) => {
        const handle = await fs.promises.open(target as string, 'w');
        during();
        await handle.writeFile(data as string);
        await handle.close();
        setTimeout(resolve, 100);
      }
    );
  });
}

it('keeps the newest values when the app quits during a save', async () => {
  const interrupted = interruptSave(() => {
    storage.set('tabs', 'x'.repeat(200));
    storage.flushSync();
  });
  storage.set('theme', 'dark');
  await interrupted;
  expect(onDisk()).toEqual({ theme: 'dark', tabs: 'x'.repeat(200) });
  expect(fs.readdirSync(dir)).toEqual(['state.json']);
});

it('still writes a change made during a save when the app quits', async () => {
  const interrupted = interruptSave(() => storage.set('theme', 'dark'));
  storage.set('theme', 'light');
  await interrupted;
  expect(onDisk()).toEqual({ theme: 'light' });
  storage.dispose();
  expect(onDisk()).toEqual({ theme: 'dark' });
});
