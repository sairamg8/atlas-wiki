import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialSnapshot,
  isCarryForward,
  mergeItems3Way,
  rollOverOverdueItems,
  type ConflictPolicy,
  type TesseraItem,
} from '../src/index.ts';

const START = 1_700_000_000_000;
const EVENING = START + 10_000;
const MORNING = START + 20_000;
const LATER = START + 30_000;
const POLICIES: ConflictPolicy[] = ['auto', 'lww', 'prompt', 'copy'];

const base: TesseraItem = {
  ...createInitialSnapshot(START).items[0]!,
  id: 'a',
  title: 'Pay rent',
  status: 'todo',
  dueDate: '2026-12-22',
  carriedFromDate: null,
  tags: [],
  items: [{ id: 's1', text: 'one', done: false }],
  deletedAt: undefined,
  updatedAt: START,
};

const edit = (
  over: Partial<TesseraItem>,
  at = EVENING,
  from = base
): TesseraItem => ({ ...from, ...over, updatedAt: at });
const carry = (from: TesseraItem, today: string, at: number): TesseraItem =>
  rollOverOverdueItems([from], today, at).items[0]!;
const dates = (it: TesseraItem) => [
  it.dueDate ?? null,
  it.carriedFromDate ?? null,
];

/** Merges in both directions, expects one result without conflicts, and checks that it is stable. */
function mergeBothWays(
  a: TesseraItem,
  b: TesseraItem,
  policy: ConflictPolicy = 'auto',
  from = base
): TesseraItem {
  const there = mergeItems3Way([from], [a], [b], policy);
  const back = mergeItems3Way([from], [b], [a], policy);
  assert.deepEqual(
    there.items,
    back.items,
    `same result on both devices (${policy})`
  );
  assert.equal(there.items.length, 1, `no conflict copy (${policy})`);
  assert.equal(
    there.conflicts.length + back.conflicts.length,
    0,
    `no conflict prompt (${policy})`
  );
  const merged = there.items[0]!;
  for (const side of [a, b, merged]) {
    assert.deepEqual(
      mergeItems3Way([from], [merged], [side], policy).items,
      [merged],
      'merging again changes nothing'
    );
    assert.deepEqual(
      mergeItems3Way([from], [side], [merged], policy).items,
      [merged],
      'merging again changes nothing'
    );
  }
  return merged;
}

const carried = carry(base, '2026-12-23', MORNING);
const userChanges: Array<[string, Partial<TesseraItem>]> = [
  ['delete', { deletedAt: EVENING }],
  ['new date', { dueDate: '2026-12-25' }],
  ['cleared date', { dueDate: null }],
  ['date set to today', { dueDate: '2026-12-23' }],
];

test('isCarryForward tells the automatic move from a date the user chose', () => {
  const twice = carry(carried, '2026-12-24', LATER);
  assert.equal(isCarryForward(base, carried), true);
  assert.equal(isCarryForward(base, twice), true);
  assert.equal(isCarryForward(carried, twice), true);
  assert.equal(isCarryForward(base, base), false);
  for (const [name, change] of userChanges)
    assert.equal(isCarryForward(base, edit(change)), false, name);
  // Moved by the user first, then carried from that new day.
  assert.equal(
    isCarryForward(
      base,
      carry(edit({ dueDate: '2026-12-23' }), '2026-12-24', LATER)
    ),
    false
  );
  assert.equal(
    isCarryForward(edit({ dueDate: null }), edit({ dueDate: '2026-12-23' })),
    false
  );
  assert.equal(isCarryForward(null, carried), false);
});

for (const [name, change] of userChanges) {
  test(`${name} by the user beats a carry-forward on another device`, () => {
    for (const policy of POLICIES) {
      for (const at of [EVENING, MORNING, LATER]) {
        const user = edit(change, at);
        const merged = mergeBothWays(carried, user, policy);
        assert.deepEqual(dates(merged), dates(user));
        assert.equal(merged.deletedAt, user.deletedAt);
        // A stored copy without a base is compared by time alone, so the result must be newer.
        assert.ok(merged.updatedAt > carried.updatedAt || at === LATER);
        assert.deepEqual(
          mergeItems3Way([], [carried], [merged], 'auto').items,
          [merged]
        );
      }
    }
  });

  test(`${name} survives a third device that carried the todo and syncs later`, () => {
    const merged = mergeBothWays(carried, edit(change));
    const nextDay = carry(base, '2026-12-26', LATER);
    // This one had already synced the first carry before it went offline.
    const nextDayFromCarried = carry(carried, '2026-12-26', LATER);
    for (const policy of POLICIES) {
      for (const [from, third] of [
        [base, nextDay],
        [carried, nextDayFromCarried],
      ] as const) {
        const result = mergeBothWays(third, merged, policy, from);
        assert.deepEqual(dates(result), dates(merged));
        assert.equal(result.deletedAt, merged.deletedAt);
      }
    }
  });
}

test('a new date beats a carry-forward of a todo that was already carried before', () => {
  const next = carry(carried, '2026-12-24', LATER);
  const user = edit(
    { dueDate: '2026-12-30', carriedFromDate: null },
    MORNING + 1,
    carried
  );
  assert.deepEqual(dates(mergeBothWays(next, user, 'prompt', carried)), [
    '2026-12-30',
    null,
  ]);
});

test('a carry-forward and edits of other fields both survive', () => {
  const user = edit({
    title: 'Pay rent and power',
    body: 'Notes',
    tags: ['home'],
    status: 'inprogress',
    items: [{ id: 's1', text: 'one', done: true }],
  });
  for (const policy of POLICIES) {
    const merged = mergeBothWays(carried, user, policy);
    assert.deepEqual(dates(merged), ['2026-12-23', '2026-12-22']);
    for (const field of ['title', 'body', 'tags', 'status', 'items'] as const)
      assert.deepEqual(merged[field], user[field]);
  }
});

test('a completed todo keeps its own date against a carry-forward', () => {
  for (const policy of POLICIES) {
    const merged = mergeBothWays(carried, edit({ status: 'done' }), policy);
    assert.equal(merged.status, 'done');
    assert.deepEqual(dates(merged), ['2026-12-22', null]);
    // Completed after its own carry, on an earlier or a later day than the other device's.
    for (const [doneDay, otherDay] of [
      ['2026-12-23', '2026-12-24'],
      ['2026-12-24', '2026-12-23'],
    ] as const) {
      const done = {
        ...carry(base, doneDay, MORNING),
        status: 'done' as const,
        updatedAt: MORNING + 1,
      };
      const both = mergeBothWays(carry(base, otherDay, LATER), done, policy);
      assert.equal(both.status, 'done');
      assert.deepEqual(dates(both), [doneDay, '2026-12-22']);
    }
  }
});

test("real edits on the carried side survive while its date yields to the user's date", () => {
  const edited = { ...carried, title: 'Pay rent today' };
  for (const policy of POLICIES) {
    for (const change of [
      { dueDate: '2026-12-25', priority: 'critical' as const },
      { dueDate: null, priority: 'low' as const },
    ]) {
      const merged = mergeBothWays(edited, edit(change), policy);
      assert.equal(merged.title, 'Pay rent today');
      assert.equal(merged.priority, change.priority);
      assert.deepEqual(dates(merged), [change.dueDate, null]);
    }
  }
});

test('a carried side with real edits meets a delete by the newer time, as before', () => {
  const edited = { ...carried, title: 'Pay rent today' };
  const older = mergeBothWays(edited, edit({ deletedAt: EVENING }));
  assert.equal(older.deletedAt, undefined);
  assert.equal(older.title, 'Pay rent today');
  assert.deepEqual(dates(older), ['2026-12-23', '2026-12-22']);
  assert.equal(
    mergeBothWays(edited, edit({ deletedAt: LATER }, LATER)).deletedAt,
    LATER
  );
  assert.equal(
    mergeItems3Way([base], [edited], [edit({ deletedAt: EVENING })], 'prompt')
      .conflicts.length,
    1
  );
});

test('carry-forwards on both sides never conflict and the later day stays', () => {
  for (const policy of POLICIES) {
    assert.deepEqual(
      dates(mergeBothWays(carried, carry(base, '2026-12-23', LATER), policy)),
      ['2026-12-23', '2026-12-22']
    );
    // The later day wins even when that device's clock is behind.
    for (const at of [EVENING, LATER]) {
      const later = carry(base, '2026-12-24', at);
      assert.deepEqual(dates(mergeBothWays(carried, later, policy)), [
        '2026-12-24',
        '2026-12-22',
      ]);
      const merged = mergeBothWays(
        { ...carried, title: 'Renamed' },
        { ...later, priority: 'critical' },
        policy
      );
      assert.deepEqual(
        [merged.title, merged.priority, ...dates(merged)],
        ['Renamed', 'critical', '2026-12-24', '2026-12-22']
      );
    }
  }
});

test("a prompt about another field keeps the user's date and reports the real cloud copy", () => {
  const edited = { ...carried, title: 'Title A' };
  const user = edit({ title: 'Title B', dueDate: '2026-12-25' });
  const onCarried = mergeItems3Way([base], [edited], [user], 'prompt');
  assert.equal(onCarried.conflicts.length, 1);
  assert.equal(onCarried.items[0]!.title, 'Title A');
  assert.deepEqual(dates(onCarried.items[0]!), ['2026-12-25', null]);
  // The cloud copy becomes the next base, so it must stay exactly what the cloud holds.
  const onUser = mergeItems3Way([base], [user], [edited], 'prompt');
  assert.deepEqual(onUser.conflicts[0]!.remoteItem, edited);
  assert.deepEqual(dates(onUser.items[0]!), ['2026-12-25', null]);
});

test('without a base the newer copy wins, as before', () => {
  for (const [name, change] of userChanges) {
    const user = edit(change);
    assert.deepEqual(
      mergeItems3Way([], [carried], [user], 'auto').items,
      [carried],
      name
    );
    assert.deepEqual(
      mergeItems3Way([], [user], [carried], 'auto').items,
      [carried],
      name
    );
    assert.equal(
      mergeItems3Way([], [carried], [user], 'prompt').conflicts.length,
      1,
      name
    );
  }
});
