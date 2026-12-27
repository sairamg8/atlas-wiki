// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';

import { getDeviceId } from './config';

const native = vi.hoisted(() => ({ id: 'phone-1' }));
vi.mock('./token-store', () => ({
  GDriveToken: { installId: async () => ({ id: native.id }) },
}));

beforeEach(() => {
  localStorage.clear();
  native.id = 'phone-1';
});

it('keeps the id of an install, also over the update that adds install ids', async () => {
  localStorage.setItem('atlas:gdrive-device-id', 'android-old');
  expect(await getDeviceId()).toBe('android-old');
  expect(await getDeviceId()).toBe('android-old');
});

it('gives a phone that got its data from another phone its own id', async () => {
  const first = await getDeviceId();
  // The new phone has the same localStorage but its own native id.
  native.id = 'phone-2';
  const second = await getDeviceId();
  expect(second).not.toBe(first);
  expect(await getDeviceId()).toBe(second);
});

it('stays the same with a full storage, over a restart too', async () => {
  const setItem = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
  const id = await getDeviceId();
  expect(await getDeviceId()).toBe(id);
  native.id = 'phone-2';
  expect(await getDeviceId()).not.toBe(id);
  setItem.mockRestore();
});
