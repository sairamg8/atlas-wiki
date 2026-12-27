import assert from 'node:assert/strict';
import test from 'node:test';
import { createBlankSnapshot, createInitialSnapshot } from '@tessera/core';
import {
  includeReferencedWorkspaces,
  workspaceChoices,
} from '../src/services/workspaceScopes.ts';

const directory = [
  { id: 'notes', name: 'Notes' },
  { id: 'work', name: 'Work' },
];

test('fresh Todos defaults to the open AFFiNE workspace without creating records', () => {
  const snapshot = createBlankSnapshot();
  assert.deepEqual(
    workspaceChoices(snapshot, directory).map(w => w.name),
    ['Notes', 'Work']
  );
  assert.equal(includeReferencedWorkspaces(snapshot, directory), snapshot);
});

test('only used workspaces are persisted, renames use the same id and legacy tasks stay accessible', () => {
  const snapshot = createBlankSnapshot();
  const item = createInitialSnapshot().items[0]!;
  snapshot.items.push(
    { ...item, workspaceId: 'ws_personal' },
    { ...item, id: 'second', workspaceId: 'work' }
  );
  const next = includeReferencedWorkspaces(snapshot, directory);
  assert.deepEqual(
    next.workspaces.map(w => w.id),
    ['ws_personal', 'work']
  );
  assert.equal(includeReferencedWorkspaces(next, directory), next);
  const renamed = workspaceChoices(next, [{ id: 'work', name: 'Office' }]);
  assert.deepEqual(
    renamed.map(w => w.name),
    ['Office', 'Personal']
  );
  assert.equal(next.items, snapshot.items);
});

test('deleted AFFiNE workspaces stay while they hold live tasks and vanish once empty, while custom ws_ groups stay', () => {
  const snapshot = createBlankSnapshot();
  const item = createInitialSnapshot().items[0]!;
  snapshot.items.push({ ...item, id: 'task-work', workspaceId: 'work' });
  const persisted = includeReferencedWorkspaces(snapshot, directory);
  persisted.workspaces.push({
    id: 'ws_custom_group',
    name: 'Side Project',
    icon: '📁',
    colorHex: '#4f46e5',
    isDefault: false,
    sortOrder: 2,
    createdAt: 1,
    updatedAt: 1,
  });

  // 'work' deleted from AFFiNE directory, but still has a live task -> retained
  assert.deepEqual(
    workspaceChoices(persisted, [{ id: 'notes', name: 'Notes' }]).map(
      w => w.id
    ),
    ['notes', 'work', 'ws_custom_group']
  );

  // Once the task in 'work' is soft-deleted, 'work' no longer lingers as a ghost
  persisted.items[0] = { ...persisted.items[0]!, deletedAt: 100 };
  assert.deepEqual(
    workspaceChoices(persisted, [{ id: 'notes', name: 'Notes' }]).map(
      w => w.id
    ),
    ['notes', 'ws_custom_group']
  );
});
