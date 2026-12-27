// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const notify = vi.hoisted(() => ({ warning: vi.fn() }));
vi.mock('@affine/component', () => ({ notify }));

import { SafeStorage } from '../impls/safe-storage';
import { LocalStorageGlobalState } from '../impls/storage';

let full = false;
beforeEach(() => {
  localStorage.clear();
  full = true;
  const setItem = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
    function (this: Storage, key, value) {
      if (full) throw new DOMException('full', 'QuotaExceededError');
      setItem.call(this, key, value);
    }
  );
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

test('a setting changed with a full storage counts, and one message tells it', async () => {
  const state = new LocalStorageGlobalState();
  const seen: unknown[] = [];
  const sub = state.watch('theme').subscribe(value => seen.push(value));
  state.set('theme', 'dark');
  state.set('width', 3);
  sub.unsubscribe();
  expect(seen).toEqual([undefined, 'dark']);
  expect(state.get('theme')).toBe('dark');
  expect(state.keys().sort((a, b) => a.localeCompare(b))).toEqual([
    'theme',
    'width',
  ]);
  await vi.waitFor(() => expect(notify.warning).toHaveBeenCalledTimes(1));
  state.del('theme');
  expect(state.get('theme')).toBeUndefined();
});

test('what was refused is saved once there is room again', () => {
  const storage = new SafeStorage(() => localStorage);
  storage.setItem('a', 'old');
  storage.setItem('a', '1');
  expect(localStorage.getItem('a')).toBeNull();
  full = false;
  storage.setItem('b', '2');
  expect([localStorage.getItem('a'), localStorage.getItem('b')]).toEqual([
    '1',
    '2',
  ]);
  localStorage.setItem('a', 'from another tab');
  expect(storage.getItem('a')).toBe('from another tab');
});
