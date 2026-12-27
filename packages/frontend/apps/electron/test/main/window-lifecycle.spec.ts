import { EventEmitter } from 'node:events';

import {
  app,
  BrowserWindow,
  type WebContents,
  WebContentsView,
} from 'electron';
import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { beforeAppQuit } from '../../src/main/cleanup';
import { ensureHelperProcess } from '../../src/main/helper-process';
import { MainWindowManager } from '../../src/main/windows-manager/main-window';
import {
  onTabAction,
  WebContentViewsManager,
} from '../../src/main/windows-manager/tab-views';
import { WorkerManager } from '../../src/main/worker/pool';

const { getMeta, connectMain, windows, tray } = vi.hoisted(() => ({
  getMeta: vi.fn(async () => ({})),
  connectMain: vi.fn(),
  windows: new Set<BrowserWindow>(),
  tray: { enabled: true, closeToTray: false },
}));

vi.mock('electron', async () => {
  const { EventEmitter } = await import('node:events');
  class Window extends EventEmitter {
    static getAllWindows = () => [...windows];
    constructor() {
      super();
      windows.add(this as unknown as BrowserWindow);
    }
    isDestroyed = () => !windows.has(this as unknown as BrowserWindow);
    destroy = () => {
      if (this.isDestroyed()) throw new Error('double destroy');
      windows.delete(this as unknown as BrowserWindow);
      this.emit('closed');
    };
    isFocused = () => false;
    contentView = { children: [] };
    webContents = Object.assign(new EventEmitter(), { postMessage: vi.fn() });
    loadURL = vi.fn(async () => {});
    hide = vi.fn();
  }
  const app = Object.assign(new EventEmitter(), {
    isReady: () => true,
    quit: vi.fn(() => app.emit('before-quit')),
  });
  return {
    app,
    BrowserWindow: Window,
    WebContentsView: vi.fn(),
    nativeTheme: {},
  };
});
vi.mock('electron-window-state', () => ({
  default: () => ({ manage: vi.fn() }),
}));
vi.mock('../../src/shared/utils', () => ({
  isMacOS: () => false,
  isWindows: () => false,
  isLinux: () => false,
}));
vi.mock('../../src/main/shared-storage/storage', () => ({
  globalStateStorage: {
    watch: () => new Subject(),
    get: (key: string) =>
      key === 'menubarState'
        ? tray
        : key === 'tabViewsMetaSchema'
          ? {
              workbenches: [
                { id: 'one', basename: '/', activeViewIndex: 0, views: [] },
              ],
            }
          : undefined,
    set: vi.fn(),
  },
}));
vi.mock('../../src/main/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('../../src/main/config', () => ({ buildType: 'stable' }));
vi.mock('../../src/main/web-preferences', () => ({
  buildWebPreferences: () => ({}),
}));
vi.mock('../../src/main/handlers', () => ({ allHandlers: {} }));
vi.mock('../../src/main/events', () => ({ allEvents: {} }));
vi.mock('../../src/main/helper-process', () => ({
  ensureHelperProcess: vi.fn(async () => ({ connectMain, rpc: { getMeta } })),
}));

describe('desktop startup and shutdown', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tray.closeToTray = false;
  });

  it('unsubscribes tab events on quit with the subscription as receiver', () => {
    const off = onTabAction(vi.fn());
    expect(() => off()).not.toThrow();
  });

  it('opens a tab that was saved before its workspace was known at the start page', async () => {
    const manager = WebContentViewsManager.instance;
    const loadURL = vi.fn(async () => {});
    manager.tabViewsMap.set('one', {
      webContents: { isDestroyed: () => false, loadURL },
    } as unknown as WebContentsView);
    const meta = vi.spyOn(manager, 'tabViewsMeta', 'get');
    const load = async (basename: string) => {
      const views = [{ id: 'view', path: { pathname: '/all' } }];
      meta.mockReturnValue({
        workbenches: [{ id: 'one', basename, activeViewIndex: 0, views }],
      });
      await manager.loadTab('one');
    };
    await load('/');
    expect(loadURL).toHaveBeenLastCalledWith('assets://./');
    await load('/workspace/w');
    expect(loadURL).toHaveBeenLastCalledWith('assets://./workspace/w/all');
    meta.mockRestore();
    manager.tabViewsMap.delete('one');
  });

  it('does not publish a closed window if the helper finishes late', async () => {
    const manager = MainWindowManager.instance;
    const pending = manager.ensureMainWindow();
    const win = BrowserWindow.getAllWindows()[0];
    win.destroy();
    await expect(pending).rejects.toThrow(/closed/i);
    expect(connectMain).not.toHaveBeenCalled();
    expect(manager.mainWindow).toBeUndefined();
  });

  it('releases a loading worker when the last tab closes', async () => {
    const sender = Object.assign(new EventEmitter(), {
      isDestroyed: () => false,
    });
    const manager = WorkerManager.instance;
    const connecting = manager.connectWorker(
      'test',
      'port',
      sender as unknown as WebContents
    );
    await vi.waitFor(() =>
      expect(manager.workers.get('test')?.ports.size).toBe(1)
    );
    const worker = manager.workers.get('test')?.browserWindow;
    sender.emit('destroyed');
    expect(await connecting).toBeUndefined();
    expect(worker?.isDestroyed()).toBe(true);
    expect(worker?.webContents.postMessage).not.toHaveBeenCalled();
    expect(manager.workers.size).toBe(0);
  });

  it('reuses a hidden window and cancels pending tab creation on quit', async () => {
    const meta = Promise.withResolvers<Record<string, never>>();
    getMeta.mockReturnValue(meta.promise);
    const manager = MainWindowManager.instance;
    const [win, second] = await Promise.all([
      manager.ensureMainWindow(),
      manager.ensureMainWindow(),
    ]);
    expect(second).toBe(win);
    expect(win.isDestroyed()).toBe(false);
    expect(ensureHelperProcess).toHaveBeenCalled();
    await vi.waitFor(() => expect(getMeta).toHaveBeenCalledTimes(2));
    tray.closeToTray = true;
    win.emit('close', { preventDefault: vi.fn() });
    expect(win.hide).toHaveBeenCalledOnce();
    expect(await manager.ensureMainWindow()).toBe(win);

    const cleanup = vi.fn();
    beforeAppQuit(cleanup);
    win.once('closed', () => app.emit('before-quit'));
    tray.closeToTray = false;
    win.emit('close', { preventDefault: vi.fn() });
    meta.resolve({});
    await new Promise(resolve => setImmediate(resolve));
    expect(cleanup).toHaveBeenCalledOnce();
    expect(manager.mainWindow).toBeUndefined();
    expect(WebContentsView).not.toHaveBeenCalled();
    await expect(manager.ensureMainWindow()).rejects.toThrow(/quit/i);
    expect(BrowserWindow.getAllWindows()).toHaveLength(0);
  });
});
