import { EventEmitter } from 'node:events';

import { app, type WebContents } from 'electron';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type * as LastChanges from '../../src/main/last-changes';

const window = vi.hoisted(() => ({ hide: vi.fn() }));
vi.mock('electron', async () => {
  const { EventEmitter } = await import('node:events');
  const app = Object.assign(new EventEmitter(), {
    ended: false,
    quit: vi.fn(() => {
      const event = { preventDefault: vi.fn() };
      app.emit('before-quit', event);
      app.ended = !event.preventDefault.mock.calls.length;
    }),
  });
  return { app, BrowserWindow: { getAllWindows: () => [window] } };
});
vi.mock('../../src/main/logger', () => ({ logger: { warn: vi.fn() } }));
vi.mock('../../src/main/shared-storage/storage', () => ({
  globalStateStorage: { set: vi.fn() },
}));

let changes: typeof LastChanges;
const ended = () => (app as unknown as { ended: boolean }).ended;
const openTab = () => {
  const tab = new EventEmitter() as unknown as WebContents;
  changes.setSendsLastChanges(tab, true);
  return tab;
};

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  app.removeAllListeners();
  window.hide.mockClear();
  Object.assign(app, { ended: false });
  await import('../../src/main/cleanup');
  changes = await import('../../src/main/last-changes');
});
afterEach(() => void vi.useRealTimers());

it('hides the window at once and ends when every tab has sent its changes', () => {
  const asked = vi.fn();
  changes.sendLastChanges$.subscribe(asked);
  const [one, two] = [openTab(), openTab()];
  app.quit();
  expect(asked).toHaveBeenCalledOnce();
  expect(window.hide).toHaveBeenCalledOnce();
  changes.lastChangesSent(one);
  expect(ended()).toBe(false);
  changes.lastChangesSent(two);
  expect(ended()).toBe(true);
});

it('ends after ten seconds when a tab does not answer', () => {
  openTab();
  app.quit();
  vi.advanceTimersByTime(9_900);
  expect(ended()).toBe(false);
  vi.advanceTimersByTime(200);
  expect(ended()).toBe(true);
});

it('ends at once when nobody is signed in', () => {
  app.quit();
  expect(ended()).toBe(true);
});

it.each([
  ['its tab closes', (tab: WebContents) => tab.emit('destroyed')],
  ['the person quits again', () => app.quit()],
])('does not wait any longer when %s', (_name, happens) => {
  const tab = openTab();
  app.quit();
  expect(ended()).toBe(false);
  happens(tab);
  expect(ended()).toBe(true);
});

it('stays when the window is opened again meanwhile', () => {
  const tab = openTab();
  app.quit();
  changes.stayOpen();
  changes.lastChangesSent(tab);
  vi.advanceTimersByTime(20_000);
  expect(ended()).toBe(false);
  // The next time it waits again.
  app.quit();
  expect(ended()).toBe(false);
  changes.lastChangesSent(tab);
  expect(ended()).toBe(true);
});
