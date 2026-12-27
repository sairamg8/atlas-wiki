import { expect, it, vi } from 'vitest';

const ipc = vi.hoisted(() => ({ on: vi.fn(), removeListener: vi.fn() }));
vi.mock('electron', () => ({
  ipcMain: ipc,
  powerMonitor: { isOnBatteryPower: () => true },
  webContents: { fromId: () => undefined },
}));
vi.mock('../../src/main/logger', () => ({ logger: { debug: vi.fn() } }));
vi.mock('../../src/main/cleanup', () => ({ beforeAppQuit: vi.fn() }));
vi.mock('../../src/main/security-restrictions', () => ({
  checkSource: () => true,
}));
vi.mock('../../src/main/gdrive', () => ({ gdriveEvents: {} }));
vi.mock('../../src/main/application-menu', () => ({
  applicationMenuEvents: {},
}));
vi.mock('../../src/main/power', () => ({ powerEvents: {} }));
vi.mock('../../src/main/recording', () => ({ recordingEvents: {} }));
vi.mock('../../src/main/shared-storage', () => ({ sharedStorageEvents: {} }));
vi.mock('../../src/main/ui/events', () => ({ uiEvents: {} }));
vi.mock('../../src/main/windows-manager/popup', () => ({ popupEvents: {} }));

import { registerEvents } from '../../src/main/events';
import { appHidden$ } from '../../src/main/gdrive/visibility';

it('tells a new listener that the app started in the tray', () => {
  registerEvents();
  const subscribe = ipc.on.mock.lastCall?.[1];
  const sender = { id: 1, send: vi.fn(), once: vi.fn() };
  const channel = 'gdrive:onAppHiddenChanged';
  expect(appHidden$.value).toBe(true);
  subscribe({ sender }, 'subscribe', channel);
  expect(sender.send).toHaveBeenLastCalledWith(
    expect.any(String),
    channel,
    true
  );
});
