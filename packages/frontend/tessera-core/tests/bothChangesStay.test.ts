import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialSnapshot,
  mergeItems3Way,
  mergeSnapshots3Way,
  type TesseraItem,
  type TesseraSnapshot,
} from '../src/index.ts';

/** Two devices change different things of one entry while both are offline. */

const START = 1_700_000_000_000;
const base = createInitialSnapshot(START);

test('the todo of a board is deleted here and there someone draws: no link stays', () => {
  const scene = (...ids: string[]) =>
    JSON.stringify({
      elements: ids.map(id => ({ id, version: 1 })),
      files: {},
    });
  const board = {
    id: 'board',
    workspaceId: base.workspaces[0]!.id,
    taskId: 'todo',
    taskKey: 'TES-1',
    name: 'Board',
    sceneJson: scene('old'),
    updatedAt: START,
  };
  const withBoard = (fields: object): TesseraSnapshot => ({
    ...base,
    whiteboards: [{ ...board, ...fields }],
  });
  for (const [deleted, drawn] of [
    [START + 10, START + 20],
    [START + 20, START + 10],
  ]) {
    const here = withBoard({ taskId: null, taskKey: null, updatedAt: deleted });
    const there = withBoard({
      sceneJson: scene('old', 'new'),
      updatedAt: drawn,
    });
    for (const [local, remote] of [
      [here, there],
      [there, here],
    ]) {
      const { merged } = mergeSnapshots3Way(withBoard({}), local!, remote!);
      const { taskId, taskKey, sceneJson } = merged.whiteboards[0]!;
      assert.deepEqual(
        { taskId, taskKey, sceneJson },
        { taskId: null, taskKey: null, sceneJson: scene('old', 'new') }
      );
    }
  }
});

const steps = [
  { id: 's1', text: 'one', done: false },
  { id: 's2', text: 'two', done: false },
];
const todo: TesseraItem = {
  ...base.items[0]!,
  id: 'todo',
  status: 'todo',
  items: steps,
  deletedAt: undefined,
  updatedAt: START,
};
const withStep = (step: object, updatedAt: number): TesseraItem => ({
  ...todo,
  items: [{ ...steps[0]!, ...step }, steps[1]!],
  updatedAt,
});

test('a tick and a new text of one subtask both stay', () => {
  for (const [ticked, renamed] of [
    [START + 10, START + 20],
    [START + 20, START + 10],
  ]) {
    const here = withStep({ done: true }, ticked!);
    const there = withStep({ text: 'one more' }, renamed!);
    for (const [a, b] of [
      [here, there],
      [there, here],
    ]) {
      // Nothing collides, so also "ask me" does not ask.
      const { items, conflicts } = mergeItems3Way([todo], [a!], [b!], 'prompt');
      assert.equal(conflicts.length, 0);
      assert.deepEqual(items[0]!.items, [
        { id: 's1', text: 'one more', done: true },
        steps[1],
      ]);
    }
  }
});

test('two new texts of one subtask: the later one wins, the tick stays', () => {
  const here = withStep({ text: 'here', done: true }, START + 10);
  const there = withStep({ text: 'there' }, START + 20);
  const { items } = mergeItems3Way([todo], [here], [there]);
  assert.deepEqual(items[0]!.items![0], {
    id: 's1',
    text: 'there',
    done: true,
  });
});

test('a board gets a new name here and there someone draws later: both stay', () => {
  const scene = (...ids: string[]) =>
    JSON.stringify({ elements: ids.map(id => ({ id, version: 1 })) });
  const board = {
    id: 'board',
    workspaceId: base.workspaces[0]!.id,
    taskId: null,
    taskKey: null,
    name: 'Bord',
    sceneJson: scene('old'),
    updatedAt: START,
  };
  const withBoard = (fields: object) => ({
    ...base,
    whiteboards: [{ ...board, ...fields }],
  });
  const renamed = withBoard({ name: 'Board', updatedAt: START + 1 });
  const drawn = withBoard({
    sceneJson: scene('old', 'new'),
    updatedAt: START + 2,
  });
  for (const [here, there] of [
    [renamed, drawn],
    [drawn, renamed],
  ] as const) {
    const merged = mergeSnapshots3Way(withBoard({}), here, there).merged;
    assert.equal(merged.whiteboards[0]!.name, 'Board');
    assert.match(merged.whiteboards[0]!.sceneJson, /new/);
  }
});
