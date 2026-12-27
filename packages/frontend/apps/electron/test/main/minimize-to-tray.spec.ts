import { EventEmitter } from 'node:events';

import type { BrowserWindow } from 'electron';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { minimizeToTray } from '../../src/main/windows-manager/minimize-to-tray';

function setup(enabled = true) {
  const calls: string[] = [];
  const window = Object.assign(new EventEmitter(), {
    restore: () => calls.push('restore'),
    hide: () => calls.push('hide'),
    isDestroyed: () => false,
    isMinimized: () => false,
  });
  minimizeToTray(window as unknown as BrowserWindow, () => enabled);
  return { window, calls };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test('X11: hides only after the window has settled as restored', () => {
  const { window, calls } = setup();
  window.emit('minimize');
  vi.advanceTimersByTime(100);
  window.emit('restore');
  vi.advanceTimersByTime(100);
  expect(calls).toEqual(['restore']);
  // The desktop minimizes it once more: start over, never hide it minimized.
  window.emit('minimize');
  vi.advanceTimersByTime(100);
  expect(calls).toEqual(['restore', 'restore']);
  vi.runAllTimers();
  expect(calls).toEqual(['restore', 'restore', 'hide']);

  // Reopening the window later must not hide it again.
  window.emit('restore');
  vi.runAllTimers();
  expect(calls).toEqual(['restore', 'restore', 'hide']);
});

test('Wayland: hides although no restore is reported', () => {
  const { window, calls } = setup();
  window.emit('minimize');
  vi.runAllTimers();
  expect(calls).toEqual(['restore', 'hide']);
});

test('leaves a normal minimize alone when the setting is off', () => {
  const { window, calls } = setup(false);
  window.emit('minimize');
  vi.runAllTimers();
  expect(calls).toEqual([]);
});

test('does not touch a window that closed meanwhile', () => {
  const { window, calls } = setup();
  window.emit('minimize');
  window.isDestroyed = () => true;
  vi.runAllTimers();
  expect(calls).toEqual(['restore']);
});

test('slow desktop: waits for the restore before hiding', () => {
  const { window, calls } = setup();
  window.isMinimized = () => true;
  window.emit('minimize');
  vi.advanceTimersByTime(600);
  expect(calls).toEqual(['restore']);
  window.isMinimized = () => false;
  window.emit('restore');
  vi.runAllTimers();
  expect(calls).toEqual(['restore', 'hide']);
});

test('no restore at all: stays minimized, and reopening it works', () => {
  const { window, calls } = setup();
  window.isMinimized = () => true;
  window.emit('minimize');
  vi.runAllTimers();
  // The user opens it from the dock.
  window.isMinimized = () => false;
  window.emit('restore');
  vi.runAllTimers();
  expect(calls).toEqual(['restore']);
});

test('opened again during the wait: stays open', () => {
  const { window, calls } = setup();
  window.emit('minimize');
  vi.advanceTimersByTime(100);
  window.emit('show');
  vi.runAllTimers();
  expect(calls).toEqual(['restore']);
});
