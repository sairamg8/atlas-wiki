// @vitest-environment happy-dom
// Todos of one Google account never reach the Drive or the screen of another one.
import 'fake-indexeddb/auto';
import { act, cleanup, renderHook } from '@testing-library/react';
import {
  createActiveFocus,
  createInitialSnapshot,
  type TesseraSnapshot,
} from '@tessera/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { openAccountTodos } from '../services/accountTodos';
import { setExternalOAuthProvider } from '../services/externalOAuth';
import * as idb from '../services/idbStore';
import {
  SNAPSHOT_STORAGE_KEY,
  SYNC_STATE_STORAGE_KEY,
} from '../services/storage';
import { TodosProvider, useTodosContext } from './useTodosSync';

const [ANN, BOB] = ['Ann@example.test', 'bob@example.test'];
const demo = createInitialSnapshot(1_700_000_000_000);
const todos = (id: string, title: string): TesseraSnapshot => ({
  ...demo,
  updatedAt: 1_700_000_000_000,
  sessions: [],
  tethers: [],
  whiteboards: [],
  items: [{ ...demo.items[0]!, id, key: `TES-${id}`, title }],
});

/** One Todos file per account; the access token names the account. */
let drives: Record<string, { content: TesseraSnapshot; rev: number }>;
const googleDrive = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  const email = new Headers(init?.headers)
    .get('Authorization')!
    .replace('Bearer ', '');
  const drive = drives[email]!;
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), {
      headers: { etag: `"${drive.rev}"` },
    });
  const file = {
    id: `file-of-${email}`,
    name: 'atlas_action_v1.json',
    headRevisionId: `r${drive.rev}`,
    parents: ['root'],
    spaces: ['drive'],
    createdTime: '2026-01-01',
  };
  if (url.includes('/upload/')) {
    const body = String(init?.body);
    const start = body.startsWith('{') ? 0 : body.indexOf('{"schemaVersion"');
    drive.content = JSON.parse(body.slice(start, body.lastIndexOf('}') + 1));
    drive.rev++;
    return json(file);
  }
  if (url.includes('folder')) return json({ files: [{ id: 'root' }] });
  if (url.includes('/files?')) return json({ files: [file] });
  if (url.includes('alt=media')) return json(drive.content);
  return json(url.includes('/files/') ? file : {});
}) as typeof fetch;

let email: string | null;
let changed = () => {};
const app = () =>
  renderHook(() => useTodosContext(), { wrapper: TodosProvider });
/** Short steps: act() holds the renders back until it ends, unlike the real app. */
const settle = async (ms: number) => {
  for (let i = 0; i < ms / 20; i++)
    await act(() => new Promise(resolve => setTimeout(resolve, 20)));
};
const until = async (check: () => void) => {
  for (let i = 0; i < 300; i++) {
    try {
      return check();
    } catch {
      await settle(20);
    }
  }
  check();
};
type App = ReturnType<typeof app>['result'];
const titles = (snapshot: TesseraSnapshot) =>
  snapshot.items.filter(it => !it.deletedAt).map(it => it.title);
const onDrive = (of: string) => titles(drives[of]!.content);

beforeEach(async () => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  });
  for (const key of [ANN, BOB])
    await idb.idbSet(`tessera_flow_account_v1:${key.toLowerCase()}`, null);
  await idb.idbSet(SNAPSHOT_STORAGE_KEY, null);
  await idb.idbSet(SYNC_STATE_STORAGE_KEY, null);
  drives = {
    [ANN]: { content: todos('1', 'Todo of Ann'), rev: 1 },
    [BOB]: { content: todos('2', 'Todo of Bob'), rev: 1 },
  };
  vi.stubGlobal('fetch', googleDrive);
  setExternalOAuthProvider({
    signInHint: '',
    onChange: listener => {
      changed = listener;
      return () => {};
    },
    status: async () => ({
      configured: true,
      clientId: null,
      hasRefreshToken: email !== null,
      email,
    }),
    token: async () => {
      if (!email) throw new Error('Not signed in to Google Drive.');
      return { accessToken: email, expiresAt: Date.now() + 3e6, email };
    },
  });
});
afterEach(() => {
  cleanup();
  setExternalOAuthProvider(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const add = (result: App, title: string) =>
  act(async () =>
    result.current.setSnapshot(s => ({
      ...s,
      updatedAt: Date.now(),
      items: [
        ...s.items,
        { ...demo.items[1]!, id: title, title, updatedAt: Date.now() },
      ],
    }))
  );

const shows = (result: App, expected: string[]) =>
  until(() => expect(titles(result.current.snapshot)).toEqual(expected));
const signIn = async (result: App, next: string | null) => {
  email = next;
  changed();
  await until(() => {
    expect(result.current.oauthStatusReady).toBe(true);
    expect(result.current.driveMeta.accountEmail).toBe(next);
    if (next && result.current.driveMeta.connected)
      expect(result.current.driveMeta.lastSyncedAt).toBeTruthy();
  });
};

it('another account gets its own todos, and the first one finds its own again', async () => {
  email = ANN;
  const { result } = app();
  await shows(result, ['Todo of Ann']);

  await signIn(result, null);
  await add(result, 'Written signed out');
  await signIn(result, BOB);
  await shows(result, ['Todo of Bob']);
  await add(result, 'New for Bob');
  await until(() =>
    expect(onDrive(BOB)).toEqual(['Todo of Bob', 'New for Bob'])
  );
  expect(onDrive(ANN)).toEqual(['Todo of Ann']);

  await signIn(result, null);
  await shows(result, ['Todo of Bob', 'New for Bob']);
  await signIn(result, ANN);
  await shows(result, ['Todo of Ann', 'Written signed out']);
  await until(() =>
    expect(onDrive(ANN)).toEqual(['Todo of Ann', 'Written signed out'])
  );
  expect(onDrive(BOB)).toEqual(['Todo of Bob', 'New for Bob']);
}, 30_000);

it('a switch while the app was closed keeps both apart too', async () => {
  email = ANN;
  const first = app();
  await shows(first.result, ['Todo of Ann']);
  await until(() =>
    expect(first.result.current.syncState.account).toBe('ann@example.test')
  );
  await settle(100);
  first.unmount();

  email = BOB;
  const { result } = app();
  await shows(result, ['Todo of Bob']);
  await settle(300);
  expect(onDrive(BOB)).toEqual(['Todo of Bob']);
}, 30_000);

it('a running focus timer stays with its account, paused', async () => {
  email = ANN;
  const { result } = app();
  await shows(result, ['Todo of Ann']);
  await signIn(result, null);
  await act(async () =>
    result.current.setActiveFocus(
      createActiveFocus(result.current.snapshot.items[0]!)
    )
  );
  await signIn(result, BOB);
  expect(result.current.activeFocus).toBeNull();
  await signIn(result, null);
  await signIn(result, ANN);
  expect(result.current.activeFocus).toMatchObject({
    itemId: '1',
    running: false,
  });
}, 30_000);

it('the first account to sign in takes the todos written before', async () => {
  email = null;
  const { result } = app();
  await until(() => expect(result.current.oauthStatusReady).toBe(true));
  await add(result, 'Before any account');
  await signIn(result, ANN);
  await until(() =>
    expect(onDrive(ANN).sort()).toEqual(['Before any account', 'Todo of Ann'])
  );
}, 30_000);

it('uploads nothing and keeps the todos when they cannot be put away', async () => {
  email = ANN;
  const { result } = app();
  await shows(result, ['Todo of Ann']);
  await signIn(result, null);
  vi.spyOn(idb, 'idbChange').mockResolvedValue(false);
  await signIn(result, BOB);
  expect(titles(result.current.snapshot)).toEqual(['Todo of Ann']);
  expect(result.current.driveMeta.connected).toBe(false);
  expect(result.current.toast?.message).toContain(BOB);
  await act(async () => void (await result.current.handleSyncNow()));
  expect(result.current.lastSyncError).toContain('belong to ann@example.test');
  expect(onDrive(BOB)).toEqual(['Todo of Bob']);
}, 30_000);

it('a second tab does not put the todos of the new account away as those of the old one', async () => {
  const sync = { deviceId: 'laptop', localSeq: 1, lastSyncedSeq: 1 };
  const old = {
    snapshot: todos('1', 'Todo of Ann'),
    syncState: { ...sync, account: 'ann@example.test' } as never,
  };
  await idb.idbSet(SNAPSHOT_STORAGE_KEY, old.snapshot);
  await idb.idbSet(SYNC_STATE_STORAGE_KEY, old.syncState);
  const first = await openAccountTodos('bob@example.test', old);
  const second = await openAccountTodos('bob@example.test', old);
  expect([first?.moved, second?.moved]).toEqual([true, false]);
  expect(second?.snapshot.items).toEqual([]);
  const back = await openAccountTodos('ann@example.test', second!);
  expect(titles(back!.snapshot)).toEqual(['Todo of Ann']);
});
