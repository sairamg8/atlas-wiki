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
const scene = (...ids: string[]) =>
  JSON.stringify({ elements: ids.map(id => ({ id, version: 1 })), files: {} });

const base = createInitialSnapshot(START);
const workspaceId = base.workspaces[0]!.id;
base.clusters = [
  {
    id: 'area',
    workspaceId,
    name: 'Area',
    x: 1,
    y: 1,
    w: 9,
    h: 9,
    color: 'sky',
    updatedAt: START,
  },
];
const withBoard = (sceneJson: string): TesseraSnapshot => ({
  ...base,
  whiteboards: [
    { id: 'board', workspaceId, name: 'Board', sceneJson, updatedAt: START },
  ],
});

type List = 'whiteboards' | 'workspaces' | 'clusters' | 'deskTabs';
const change = (
  from: TesseraSnapshot,
  list: List,
  fields: object,
  updatedAt: number
) => ({
  ...from,
  [list]: from[list]!.map((entry, i) =>
    i ? entry : { ...entry, ...fields, updatedAt }
  ),
});

/** The first entry of `list` on both devices, for either order of the edits. */
function merged(from: TesseraSnapshot, list: List, one: object, two: object) {
  return [
    [START + 10, START + 20],
    [START + 20, START + 10],
  ].flatMap(([first, second]) => {
    const here = change(from, list, one, first!);
    const there = change(from, list, two, second!);
    const a = mergeSnapshots3Way(from, here, there).merged;
    const b = mergeSnapshots3Way(from, there, here).merged;
    assert.deepEqual(a[list], b[list], 'the same on both devices');
    // A third device that has no base compares by time alone.
    const third = mergeSnapshots3Way(null, here, a).merged;
    assert.deepEqual(third[list]![0], a[list]![0]);
    return [a[list]![0]!];
  });
}

for (const [list, one, two] of [
  ['workspaces', { name: 'Renamed' }, { colorHex: '#000000' }],
  ['workspaces', { name: 'Renamed' }, { sortOrder: 7 }],
  ['clusters', { name: 'Renamed' }, { x: 50, y: 60 }],
  ['deskTabs', { label: 'Renamed' }, { clusterId: 'area' }],
] as const)
  test(`${list}: ${Object.keys(one)} here and ${Object.keys(two)} there both stay`, () => {
    for (const entry of merged(base, list, one, two))
      assert.partialDeepStrictEqual(entry, { ...one, ...two });
  });

test('a new name of a whiteboard and a drawing on it both stay', () => {
  const drawn = { sceneJson: scene('old', 'new') };
  for (const entry of merged(
    withBoard(scene('old')),
    'whiteboards',
    { name: 'Renamed' },
    drawn
  ))
    assert.partialDeepStrictEqual(entry, { name: 'Renamed', ...drawn });
});

test('a board without a scene never replaces a drawing', () => {
  const drawn = { sceneJson: scene('new') };
  for (const empty of [{ name: 'Renamed' }, { sceneJson: '' }])
    for (const from of [withBoard(''), withBoard(scene('old'))]) {
      if ('sceneJson' in empty && !from.whiteboards[0]!.sceneJson) continue;
      if ('name' in empty && from.whiteboards[0]!.sceneJson) continue;
      for (const entry of merged(from, 'whiteboards', empty, drawn))
        assert.partialDeepStrictEqual(entry, { ...empty, ...drawn });
    }
});

test('the same field on both: the later edit wins, and deleting is for the whole entry', () => {
  const names = merged(
    base,
    'workspaces',
    { name: 'Here' },
    { name: 'There' }
  ).map(entry => (entry as { name: string }).name);
  assert.deepEqual(names, ['There', 'Here']);

  const gone = START + 5;
  const [renamedLater, deletedLater] = merged(
    base,
    'workspaces',
    { deletedAt: gone },
    { name: 'Renamed' }
  );
  assert.equal(renamedLater!.deletedAt, undefined);
  assert.equal(deletedLater!.deletedAt, gone);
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
