// @vitest-environment happy-dom
// Todos that no longer fit in localStorage, with a second tab that is open or opened later.
import 'fake-indexeddb/auto';
import { act, renderHook } from '@testing-library/react';
import {
  createInitialSnapshot,
  type PersistedSyncState,
  type TesseraItem,
  type TesseraSnapshot,
} from '@tessera/core';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';

import { idbGet, idbSet, idbWritesDone } from '../services/idbStore';
import {
  PREFS_STORAGE_KEY,
  SNAPSHOT_STORAGE_KEY,
  SYNC_STATE_STORAGE_KEY,
  hasLocalSnapshot,
  isIdbOnly,
  loadPreferences,
  loadPreferencesFromIdb,
  savePreferences,
  saveSnapshot,
  saveSyncState,
} from '../services/storage';
import { TodosProvider, useTodosContext } from './useTodosSync';

/** localStorage of the browser: a size limit, and an event in the other tabs for each change. */
const data = new Map<string, string>();
let limit = Infinity;
const size = () =>
  [...data].reduce((sum, [k, v]) => sum + k.length + v.length, 0);
const change = (key: string, newValue: string | null) => {
  const oldValue = data.get(key) ?? null;
  if (newValue === null) data.delete(key);
  else data.set(key, newValue);
  if (size() > limit && newValue !== null) {
    if (oldValue === null) data.delete(key);
    else data.set(key, oldValue);
    throw new DOMException('full', 'QuotaExceededError');
  }
  if (oldValue === newValue) return;
  setTimeout(() =>
    window.dispatchEvent(
      Object.assign(new Event('storage'), { key, newValue, oldValue })
    )
  );
};
vi.stubGlobal('localStorage', {
  getItem: (key: string) => data.get(key) ?? null,
  setItem: (key: string, value: string) => change(key, String(value)),
  removeItem: (key: string) => change(key, null),
});
afterAll(() => vi.unstubAllGlobals());

const settle = (ms = 200) =>
  act(() => new Promise(resolve => setTimeout(resolve, ms)));
const blur = () => act(async () => window.dispatchEvent(new Event('blur')));
const stored = async () => {
  await idbWritesDone();
  return (await idbGet<TesseraSnapshot>(SNAPSHOT_STORAGE_KEY))!;
};
const storedSync = async () => {
  await idbWritesDone();
  return (await idbGet<PersistedSyncState>(SYNC_STATE_STORAGE_KEY))!;
};

const demo = createInitialSnapshot(1_700_000_000_000);
const photo = { id: 'p', name: 'p.jpg', size: 9, type: 'image/jpeg' };
const todo = (over: Partial<TesseraItem>, at = 1_700_000_000_000) =>
  ({
    ...demo,
    updatedAt: at,
    sessions: [],
    tethers: [],
    whiteboards: [],
    items: [
      {
        ...demo.items[0]!,
        id: 'a',
        title: 'Old',
        tags: ['work'],
        dueDate: null,
        updatedAt: at,
        ...over,
      },
    ],
  }) as TesseraSnapshot;
const big = {
  attachments: [{ ...photo, dataUrl: 'A'.repeat(50_000) }],
} as Partial<TesseraItem>;
const sync = (over: Partial<PersistedSyncState>): PersistedSyncState => ({
  deviceId: 'pc',
  localSeq: 1,
  lastSyncedSeq: 1,
  lastSyncedFileId: null,
  lastSyncedRevId: null,
  baseSnapshot: null,
  ...over,
});

async function openTab() {
  const view = renderHook(() => useTodosContext(), { wrapper: TodosProvider });
  await settle();
  const edit = (patch: Partial<TesseraItem>) =>
    view.result.current.setSnapshot(s => ({
      ...s,
      updatedAt: Date.now(),
      items: s.items.map(i => ({ ...i, ...patch, updatedAt: Date.now() })),
    }));
  return { ...view, edit, item: () => view.result.current.snapshot.items[0]! };
}

/** Todos are open here, and another tab saves an edit that localStorage refuses. */
async function openThenSaveElsewhere() {
  saveSnapshot(todo({}));
  saveSyncState(sync({}));
  const tab = await openTab();
  limit = size() + 5_000;
  const elsewhere = todo({ ...big, title: 'Renamed', tags: [] }, Date.now());
  expect(saveSnapshot(elsewhere).ok).toBe(false);
  saveSyncState(sync({ localSeq: 7, lastSyncedSeq: 6, lastSyncedRevId: 'r6' }));
  return tab;
}

beforeEach(async () => {
  await idbWritesDone();
  limit = Infinity;
  data.clear();
  for (const key of [
    SNAPSHOT_STORAGE_KEY,
    SYNC_STATE_STORAGE_KEY,
    PREFS_STORAGE_KEY,
  ])
    await idbSet(key, null);
});

it('leaving a tab without edits keeps the newer save of another tab', async () => {
  const tab = await openThenSaveElsewhere();
  // At once, before this tab has heard of it.
  await blur();
  expect((await stored()).items[0]!.title).toBe('Renamed');
  await settle();
  await blur();
  expect((await stored()).items[0]!.title).toBe('Renamed');
  expect(await storedSync()).toMatchObject({
    localSeq: 7,
    lastSyncedSeq: 6,
    lastSyncedRevId: 'r6',
  });
  tab.unmount();
});

it('an edit in the other tab comes on top of the newer save', async () => {
  const tab = await openThenSaveElsewhere();
  await settle();
  expect(tab.item().title).toBe('Renamed');
  expect(tab.result.current.syncState.lastSyncedSeq).toBe(6);
  await act(async () => tab.edit({ estimatedMin: 45 }));
  await blur();
  const item = (await stored()).items[0]!;
  expect([item.title, item.estimatedMin]).toEqual(['Renamed', 45]);
  expect(item.attachments).toHaveLength(1);
  expect((await storedSync()).localSeq).toBe(8);
  tab.unmount();
});

it('an edit made while the newer save is still being read keeps both', async () => {
  const tab = await openThenSaveElsewhere();
  // The edit follows directly on the event that tells this tab to read.
  let edited = false;
  const onStorage = (e: StorageEvent) => {
    if (edited || e.key !== `${SNAPSHOT_STORAGE_KEY}_idb_only`) return;
    edited = true;
    tab.edit({ estimatedMin: 45 });
  };
  window.addEventListener('storage', onStorage);
  await settle();
  window.removeEventListener('storage', onStorage);
  expect(edited).toBe(true);
  const item = (await stored()).items[0]!;
  expect([item.title, item.estimatedMin, item.tags]).toEqual([
    'Renamed',
    45,
    [],
  ]);
  expect(tab.item().title).toBe('Renamed');
  const state = await storedSync();
  expect(state.localSeq).toBeGreaterThan(7);
  expect(state.lastSyncedSeq).toBe(6);
  tab.unmount();
});

it('a removed tag stays removed after a restart with an old localStorage copy', async () => {
  (await openThenSaveElsewhere()).unmount();
  await settle();
  expect(hasLocalSnapshot()).toBe(true);
  const tab = await openTab();
  expect([tab.item().title, tab.item().tags]).toEqual(['Renamed', []]);
  expect(tab.result.current.syncState.localSeq).toBe(7);
  // Opening a tab changes nothing, so it saves nothing.
  const before = data.get(`${SNAPSHOT_STORAGE_KEY}_idb_only`);
  await blur();
  await idbWritesDone();
  expect(data.get(`${SNAPSHOT_STORAGE_KEY}_idb_only`)).toBe(before);
  tab.unmount();
});

it('a tab that opens while another one saves takes that save as it is', async () => {
  (await openThenSaveElsewhere()).unmount();
  await idbWritesDone();
  // The events of the save arrive while this tab still reads its copies.
  const tab = await openTab();
  await settle();
  expect([tab.item().title, tab.item().tags]).toEqual(['Renamed', []]);
  expect(tab.result.current.syncState.localSeq).toBe(7);
  tab.unmount();
});

it('the flush waits for an edit made a moment ago', async () => {
  const tab = await openThenSaveElsewhere();
  await settle();
  const w = window as { __tesseraFlushPendingWrites?: () => Promise<void> };
  await act(async () => tab.edit({ title: 'Last edit' }));
  await w.__tesseraFlushPendingWrites!();
  const saved = await idbGet<TesseraSnapshot>(SNAPSHOT_STORAGE_KEY);
  expect(saved!.items[0]!.title).toBe('Last edit');
  tab.unmount();
});

it('todos that fit again are read from localStorage', async () => {
  const tab = await openThenSaveElsewhere();
  await settle();
  await act(async () => tab.edit({ title: 'Small', attachments: [] }));
  await settle();
  expect(isIdbOnly(SNAPSHOT_STORAGE_KEY)).toBe(false);
  expect(isIdbOnly(SYNC_STATE_STORAGE_KEY)).toBe(false);
  expect(data.get(SNAPSHOT_STORAGE_KEY)).toContain('"Small"');
  tab.unmount();
});

it('makes room for the mark when localStorage is full to the last character', async () => {
  saveSnapshot(todo({}));
  const tab = await openTab();
  limit = size();
  saveSnapshot(todo({ ...big, title: 'Renamed' }, Date.now()));
  await settle();
  expect(tab.item().title).toBe('Renamed');
  expect(hasLocalSnapshot()).toBe(false);
  tab.unmount();
  const again = await openTab();
  expect(again.item().title).toBe('Renamed');
  again.unmount();
});

it('a large completion tone reaches the other tab and survives leaving it', async () => {
  const tab = await openTab();
  limit = size() + 5_000;
  const prefs = loadPreferences();
  savePreferences({
    ...prefs,
    toneSettings: {
      ...prefs.toneSettings!,
      preset: 'custom',
      customName: 'my.mp3',
      customDataUrl: 'A'.repeat(50_000),
    },
  });
  await blur();
  await settle();
  expect(tab.result.current.prefs.toneSettings?.customName).toBe('my.mp3');
  await blur();
  await idbWritesDone();
  const saved = await loadPreferencesFromIdb();
  expect(saved!.prefs.toneSettings?.customName).toBe('my.mp3');
  tab.unmount();
});

it('an old copy is not saved over newer todos that could not be read', async () => {
  (await openThenSaveElsewhere()).unmount();
  await idbWritesDone();
  const get = vi.spyOn(IDBObjectStore.prototype, 'get');
  get.mockImplementation(() => {
    throw new Error('disk trouble');
  });
  const tab = await openTab();
  get.mockRestore();
  expect(tab.result.current.toast?.message).toContain('disk trouble');
  await act(async () => tab.edit({ estimatedMin: 45 }));
  await blur();
  expect((await stored()).items[0]!.title).toBe('Renamed');
  tab.unmount();
});
