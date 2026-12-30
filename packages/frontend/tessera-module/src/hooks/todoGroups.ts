import type { Dispatch, SetStateAction } from 'react';
import type { AppPreferences, TesseraSnapshot, Workspace } from '@tessera/core';

import type { DialogConfig, DialogResult } from '../components/modalTypes';
import { createLocalId } from '../services/createLocalId';

/** A group made in Todos, not a workspace of the app nor the first placeholder. */
export const isTodoGroup = (id: string) =>
  id.startsWith('ws_') && id !== 'ws_personal';

interface TodoGroupDeps {
  /** The workspaces to choose from, the open one first. */
  workspaces: Workspace[];
  askDialog: (config: DialogConfig) => Promise<DialogResult | null>;
  setSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  setPrefs: Dispatch<SetStateAction<AppPreferences>>;
  showToast: (message: string) => void;
}

/** Create, rename and delete a group of todos. */
export function todoGroupActions({
  workspaces,
  askDialog,
  setSnapshot,
  setPrefs,
  showToast,
}: TodoGroupDeps) {
  const open = (id: string) =>
    setPrefs(p => ({
      ...p,
      activeWorkspaceId: id,
      clusterFilter: 'all',
      activeDeskTabId: 'desk_all',
    }));

  const create = async () => {
    const res = await askDialog({
      title: 'Create a todo group',
      hasInput: true,
      placeholder: 'e.g. Research, Client Work, Side Project…',
      confirmText: 'Create group',
    });
    const name = res?.value.trim();
    if (!name) return;
    const now = Date.now();
    const id = createLocalId('ws');
    setSnapshot(prev => ({
      ...prev,
      updatedAt: now,
      workspaces: [
        ...prev.workspaces,
        {
          id,
          name,
          icon: '📁',
          colorHex: '#4f46e5',
          isDefault: false,
          sortOrder: prev.workspaces.length,
          createdAt: now,
          updatedAt: now,
        },
      ],
    }));
    open(id);
    showToast(`Created group "${name}"`);
  };

  const change = (id: string, fields: Partial<Workspace>, now: number) =>
    setSnapshot(prev => ({
      ...prev,
      updatedAt: now,
      workspaces: prev.workspaces.map(w =>
        w.id === id ? { ...w, ...fields, updatedAt: now } : w
      ),
    }));

  const rename = async (id: string) => {
    const res = await askDialog({
      title: 'Rename Todo Group',
      hasInput: true,
      defaultValue: workspaces.find(w => w.id === id)?.name,
      confirmText: 'Rename',
    });
    const name = res?.value.trim();
    if (name) change(id, { name }, Date.now());
  };

  /** What is in the group stays: it moves to the open workspace. */
  const remove = async (id: string) => {
    const group = workspaces.find(w => w.id === id);
    const target = workspaces.find(w => !isTodoGroup(w.id));
    if (!group || !target) return;
    const res = await askDialog({
      title: 'Delete Todo Group?',
      message: `Delete "${group.name}"? Its todos and whiteboards move to "${target.name}".`,
      confirmText: 'Delete',
      danger: true,
    });
    if (!res) return;
    const now = Date.now();
    const move = <
      T extends {
        workspaceId: string;
        updatedAt: number;
        deletedAt?: number | null;
      },
    >(
      list: T[]
    ) =>
      list.map(e =>
        e.workspaceId === id && !e.deletedAt
          ? { ...e, workspaceId: target.id, updatedAt: now }
          : e
      );
    setSnapshot(prev => ({
      ...prev,
      items: move(prev.items),
      whiteboards: move(prev.whiteboards),
      clusters: move(prev.clusters),
      tethers: move(prev.tethers),
    }));
    change(id, { deletedAt: now }, now);
    open(target.id);
    showToast(`Deleted group "${group.name}"`);
  };

  return { create, rename, remove };
}
