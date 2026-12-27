import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createActiveFocus,
  createInitialSnapshot,
  mergeSnapshots3Way,
} from '../src/index.ts';

const initial = createInitialSnapshot(1000);
const task = initial.items[0]!;
const base = { ...initial, items: [task] };
const desktop = {
  ...base,
  items: [{ ...task, title: 'Desktop', updatedAt: 2000 }],
};
const phone = {
  ...base,
  items: [{ ...task, title: 'Phone', updatedAt: 2000 }],
};

test('a simultaneous task edit converges in either sync direction', () => {
  for (const policy of ['auto', 'lww', 'copy'] as const) {
    const forward = mergeSnapshots3Way(base, desktop, phone, policy);
    const reverse = mergeSnapshots3Way(base, phone, desktop, policy);
    assert.deepEqual(forward.merged.items, reverse.merged.items);
    assert.equal(forward.merged.items.length, policy === 'copy' ? 2 : 1);
  }
  assert.equal(
    mergeSnapshots3Way(base, phone, desktop, 'prompt').conflicts.length,
    1
  );
});

test('a simultaneous deletion beats an edit without suppressing an explicit restore', () => {
  const deleted = {
    ...base,
    items: [{ ...task, updatedAt: 2000, deletedAt: 2000 }],
  };
  for (const [local, remote] of [
    [deleted, phone],
    [phone, deleted],
  ] as const) {
    const result = mergeSnapshots3Way(base, local, remote);
    assert.equal(result.merged.items[0]?.deletedAt, 2000);
    assert.equal(
      mergeSnapshots3Way(base, local, remote, 'prompt').conflicts.length,
      1
    );
  }
  assert.equal(
    mergeSnapshots3Way(deleted, deleted, phone).merged.items[0]?.deletedAt,
    undefined
  );
});

test('two timers started at the same instant converge on one session', () => {
  const a = {
    ...initial,
    activeFocus: createActiveFocus(task, 3000, 'desktop'),
    activeFocusUpdatedAt: 3000,
  };
  const b = {
    ...initial,
    activeFocus: createActiveFocus(initial.items[1]!, 3000, 'phone'),
    activeFocusUpdatedAt: 3000,
  };
  const first = mergeSnapshots3Way(initial, a, b).merged;
  const second = mergeSnapshots3Way(initial, b, a).merged;
  assert.ok(first.activeFocus);
  assert.deepEqual(first.activeFocus, second.activeFocus);
});

test('a slower clock can stop an unchanged focus but a stale stop cannot cancel a new session', () => {
  const running = {
    ...base,
    activeFocus: createActiveFocus(task, 5000, 'desktop'),
    activeFocusUpdatedAt: 5000,
  };
  const stopped = { ...base, activeFocus: null, activeFocusUpdatedAt: 3500 };
  assert.equal(
    mergeSnapshots3Way(running, running, stopped).merged.activeFocus,
    null
  );
  const restarted = {
    ...running,
    activeFocus: createActiveFocus(task, 7000, 'desktop'),
    activeFocusUpdatedAt: 7000,
  };
  const lateStop = { ...stopped, activeFocusUpdatedAt: 9000 };
  assert.equal(
    mergeSnapshots3Way(running, lateStop, restarted).merged.activeFocus
      ?.startedAt,
    7000
  );
});

test('simultaneous workspace renames and board deletions agree in both directions', () => {
  const workspace = base.workspaces[0]!;
  const board = base.whiteboards[0]!;
  const a = {
    ...base,
    workspaces: [{ ...workspace, name: 'Dev', updatedAt: 2000 }],
    whiteboards: [{ ...board, name: 'Review', updatedAt: 2000 }],
  };
  const b = {
    ...base,
    workspaces: [{ ...workspace, name: 'Build', updatedAt: 2000 }],
    whiteboards: [{ ...board, deletedAt: 2000, updatedAt: 2000 }],
  };
  const forward = mergeSnapshots3Way(base, a, b).merged;
  const reverse = mergeSnapshots3Way(base, b, a).merged;
  assert.equal(forward.whiteboards[0]?.deletedAt, 2000);
  assert.deepEqual(forward.whiteboards, reverse.whiteboards);
  assert.deepEqual(forward.workspaces, reverse.workspaces);
});

test('offline whiteboard edits converge without reviving a deleted shape or changing the layer order again', () => {
  const scene = (id: string, deleted: boolean) => ({
    ...base,
    whiteboards: [
      {
        ...base.whiteboards[0]!,
        updatedAt: 2000,
        sceneJson: JSON.stringify({
          elements: [
            { id: 'shared', version: 2, updated: 2000, isDeleted: deleted },
            { id, version: 1, updated: 2000 },
          ],
          files: { [id]: { id } },
        }),
      },
    ],
  });
  const a = scene('phone', true);
  const b = scene('desktop', false);
  const forward = mergeSnapshots3Way(base, a, b).merged;
  const reverse = mergeSnapshots3Way(base, b, a).merged;
  const merged = JSON.parse(forward.whiteboards[0]!.sceneJson!);
  assert.equal(merged.elements.length, 3);
  assert.equal(merged.elements[0].isDeleted, true);
  assert.deepEqual(forward.whiteboards, reverse.whiteboards);
  for (const device of [a, b]) {
    const replay = mergeSnapshots3Way(base, device, forward).merged;
    assert.deepEqual(replay.whiteboards, forward.whiteboards);
  }
});

test('a 3-way whiteboard z-order change survives a later non-reorder edit on the other device', () => {
  const b0 = {
    ...base,
    whiteboards: [
      {
        ...base.whiteboards[0]!,
        updatedAt: 1000,
        sceneJson: JSON.stringify({
          elements: [
            { id: 'A', version: 1, updated: 1000 },
            { id: 'B', version: 1, updated: 1000 },
          ],
          files: {},
        }),
      },
    ],
  };
  const reordered = {
    ...b0,
    whiteboards: [
      {
        ...b0.whiteboards[0]!,
        updatedAt: 2000,
        sceneJson: JSON.stringify({
          elements: [
            { id: 'B', version: 1, updated: 1000 },
            { id: 'A', version: 1, updated: 1000 },
          ],
          files: {},
        }),
      },
    ],
  };
  const editedLater = {
    ...b0,
    whiteboards: [
      {
        ...b0.whiteboards[0]!,
        updatedAt: 3000,
        sceneJson: JSON.stringify({
          elements: [
            { id: 'A', version: 2, updated: 3000 },
            { id: 'B', version: 1, updated: 1000 },
          ],
          files: {},
        }),
      },
    ],
  };
  const forward = mergeSnapshots3Way(b0, reordered, editedLater).merged;
  const reverse = mergeSnapshots3Way(b0, editedLater, reordered).merged;
  const fIds = JSON.parse(forward.whiteboards[0]!.sceneJson!).elements.map(
    (e: { id: string }) => e.id
  );
  const rIds = JSON.parse(reverse.whiteboards[0]!.sceneJson!).elements.map(
    (e: { id: string }) => e.id
  );
  assert.deepEqual(fIds, ['B', 'A']);
  assert.deepEqual(rIds, ['B', 'A']);
});

test('a previously tombstoned session does not wipe pre-existing loggedMin during 2-sided merge', () => {
  const item = { ...base.items[0]!, loggedMin: 60, updatedAt: 1000 };
  const tombSess = {
    id: 'sess-tomb',
    itemId: item.id,
    itemKey: item.key,
    itemTitle: item.title,
    workspaceId: item.workspaceId,
    startTime: 100,
    endTime: 400,
    plannedMinutes: 5,
    actualMinutes: 5,
    fqs: 100,
    interruptionCount: 0,
    deletedAt: 1500,
    updatedAt: 1500,
  };
  const b0 = { ...base, items: [item], sessions: [tombSess] };
  const a = { ...b0, items: [{ ...item, title: 'A-title', updatedAt: 2000 }] };
  const b = { ...b0, items: [{ ...item, body: 'B-body', updatedAt: 2100 }] };
  const merged = mergeSnapshots3Way(b0, a, b).merged;
  assert.equal(merged.items[0]?.loggedMin, 60);
});
