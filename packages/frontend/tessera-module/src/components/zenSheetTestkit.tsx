/** Shared by the specs of the Zen editor: the editor in a small app, and a slow file reader. */
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { createBlankSnapshot, type TesseraItem } from '@tessera/core';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, type MockInstance, vi } from 'vitest';

import { useAppShortcuts } from '../hooks/useAppShortcuts';
import { useZenDraftActions } from '../hooks/useZenDraftActions';
import { ZenSheet } from './ZenSheet';

export const NOW = new Date(2027, 0, 20, 10).getTime();
export const todo = {
  id: 'a',
  key: 'TES-1',
  title: 'Trip',
  body: '',
  type: 'note',
  workspaceId: 'ws_personal',
  status: 'todo',
  priority: 'medium',
  vitality: 'spark',
  tags: ['x'],
  attachments: [],
  estimatedMin: 25,
  loggedMin: 0,
  dueDate: '2027-01-20',
  carriedFromDate: null,
  accent: 'amber',
  x: 0,
  y: 0,
  createdAt: 1,
  updatedAt: 1,
} as unknown as TesseraItem;

export let stored: TesseraItem;
export let sync: (over: Partial<TesseraItem>) => void;
export const ask = vi.fn();
export const popup = vi.fn();
const onError = (e: Event) => popup((e as CustomEvent).detail.message);

/** The real editor with the real save, close and shortcut code. */
export function App({ item }: { item: TesseraItem }) {
  const [snapshot, setSnapshot] = useState({
    ...createBlankSnapshot(),
    items: [item],
  });
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  stored = snapshot.items[0]!;
  sync = over =>
    setSnapshot(s => ({ ...s, items: [{ ...s.items[0]!, ...over }] }));
  const [target, setTarget] = useState<any>({
    item,
    isNew: false,
    openToken: 0, // "Open" counts on from 1
  });
  const [signal, setSignal] = useState(0);
  const zenDirtyRef = useRef(false);
  const none = vi.fn();
  const zen = useZenDraftActions({
    snapshot,
    snapshotRef,
    prefs: {} as never,
    activeFocusRef: useRef(null),
    zenDirtyRef,
    setActiveFocus: none,
    setPrefs: none,
    setSnapshot,
    setZenTarget: setTarget,
    askDialog: ask,
    showToast: none,
    allocateNextKeyNum: () => 2,
    buildItemObject: none as never,
  });
  const close = useAppShortcuts({
    zenDirtyRef,
    zenTarget: target,
    setZenTarget: setTarget,
    setSaveSignal: setSignal,
    askDialog: ask,
    dialogConfig: null,
  } as never);
  return (
    <>
      <button onClick={() => void zen.openItemInZen('a')}>Open</button>
      <ZenSheet
        isOpen={Boolean(target)}
        item={target ? stored : null}
        isNewDraft={false}
        openToken={target?.openToken}
        allItems={snapshot.items}
        workspaces={snapshot.workspaces}
        clusters={[]}
        tethers={[]}
        whiteboards={[]}
        autoStartNewTasks={false}
        hasActiveFocus={false}
        saveSignal={signal}
        onDirtyChange={dirty => (zenDirtyRef.current = dirty)}
        onSaveDraft={zen.handleSaveZenDraft}
        onClose={() => void close()}
        onDuplicate={none}
        onRecoverDraft={() => null}
        onDelete={none}
        onCreateTether={none}
        onEditTether={none}
        onDeleteTether={none}
        onOpenLinkedWhiteboard={none}
        onPreviewAttachment={none}
        onSelectItem={none}
      />
    </>
  );
}

export const typeStep = (text: string) => {
  const input = screen.getByLabelText('New subtask');
  act(() => input.focus());
  fireEvent.change(input, { target: { value: text } });
};
export const key = (init: KeyboardEventInit) =>
  act(
    async () => void window.dispatchEvent(new KeyboardEvent('keydown', init))
  );
export const ctrlS = () => key({ key: 's', ctrlKey: true, cancelable: true });
export const click = (label: string) =>
  act(async () => void fireEvent.click(screen.getByText(label)));
export const isOpen = () => screen.queryByLabelText('New subtask') !== null;

/** Readers finish only when the test says so. */
export let readers: { file: File; ok(): void; fail(message: string): void }[] =
  [];
class SlowReader {
  result: string | null = null;
  error: Error | null = null;
  onload?: () => void;
  onerror?: () => void;
  readAsDataURL(file: File) {
    readers.push({
      file,
      ok: () => {
        this.result = 'data:image/png;base64,AAAA';
        this.onload?.();
      },
      fail: message => {
        this.error = new Error(message);
        this.onerror?.();
      },
    });
  }
}
export const pick = (...names: string[]) => {
  const input = screen.getByLabelText('Attach files');
  const files = names.map(name => new File(['x'], name, { type: 'image/png' }));
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  fireEvent.change(input);
};
// The tests run in Node, but this package has no Node types.
declare const setImmediate: (run: (value: unknown) => void) => void;
const rounds = async () => {
  for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r));
};
let hashing: MockInstance<SubtleCrypto['digest']>;
/** Lets the reading, hashing and storing of a file finish. */
export const finish = (run: () => void) =>
  act(async () => {
    run();
    await rounds();
    // Hashing runs on another thread, so no number of rounds is enough for it.
    await Promise.all(hashing.mock.results.map(hash => hash.value));
    await rounds();
  });
export const files = () => stored.attachments!.map(a => a.name);

/** Call it once in each spec file. */
export function setupZenSheet() {
  beforeEach(() => {
    localStorage.clear();
    readers = [];
    vi.useFakeTimers({
      now: NOW,
      toFake: ['Date', 'setTimeout', 'clearTimeout'],
    });
    vi.stubGlobal('FileReader', SlowReader);
    hashing = vi.spyOn(crypto.subtle, 'digest');
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as never;
    window.addEventListener('atlas:error', onError);
  });
  afterEach(() => {
    cleanup();
    window.removeEventListener('atlas:error', onError);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    hashing.mockRestore();
    ask.mockReset();
    popup.mockReset();
  });
}
