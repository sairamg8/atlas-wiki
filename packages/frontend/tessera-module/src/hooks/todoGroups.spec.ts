import {
  type AppPreferences,
  createInitialSnapshot,
  type TesseraSnapshot,
  type Workspace,
} from '@tessera/core';
import { expect, it, vi } from 'vitest';

import type { DialogResult } from '../components/modalTypes';
import { todoGroupActions } from './todoGroups';

const [seed] = createInitialSnapshot(1).items;
const workspaces = [
  { id: 'app', name: 'Work' },
  { id: 'ws_house', name: 'Huose' },
] as Workspace[];

const setup = (answer: { value: string } | null) => {
  const state = {
    snapshot: {
      ...createInitialSnapshot(1),
      workspaces,
      items: [
        { ...seed!, id: 'a', workspaceId: 'ws_house' },
        { ...seed!, id: 'b', workspaceId: 'app' },
      ],
    } as TesseraSnapshot,
    prefs: { activeWorkspaceId: 'ws_house' } as AppPreferences,
  };
  const set =
    <K extends keyof typeof state>(key: K) =>
    (next: unknown) => {
      state[key] = (next as (s: unknown) => (typeof state)[K])(state[key]);
    };
  const actions = todoGroupActions({
    workspaces,
    askDialog: async () => answer as DialogResult | null,
    setSnapshot: set('snapshot'),
    setPrefs: set('prefs'),
    showToast: vi.fn(),
  });
  return { state, actions };
};
const group = (s: TesseraSnapshot) =>
  s.workspaces.find(w => w.id === 'ws_house')!;

it('gives a group a new name', async () => {
  const { state, actions } = setup({ value: ' House ' });
  await actions.rename('ws_house');
  expect(group(state.snapshot).name).toBe('House');
});

it('keeps the todos of a deleted group in the open workspace', async () => {
  const { state, actions } = setup({ value: '' });
  await actions.remove('ws_house');
  expect(group(state.snapshot).deletedAt).toEqual(expect.any(Number));
  expect(state.snapshot.items.map(i => i.workspaceId)).toEqual(['app', 'app']);
  expect(state.snapshot.items[1]!.updatedAt).toBe(seed!.updatedAt);
  expect(state.prefs.activeWorkspaceId).toBe('app');
});

it('changes nothing when the question is cancelled', async () => {
  const { state, actions } = setup(null);
  const before = state.snapshot;
  await actions.remove('ws_house');
  await actions.rename('ws_house');
  await actions.create();
  expect(state.snapshot).toBe(before);
});
