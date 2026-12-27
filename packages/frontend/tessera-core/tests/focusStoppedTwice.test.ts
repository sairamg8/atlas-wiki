import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createActiveFocus,
  createInitialSnapshot,
  finalizeFocusSession,
  mergeSnapshots3Way,
  type TesseraSnapshot,
} from '../src/index.ts';

const MIN = 60_000;

test('a focus that two devices stop while they are offline counts once', () => {
  const start = 1_800_000_000_000;
  const seed = createInitialSnapshot(start);
  const item = { ...seed.items[0]!, loggedMin: 0 };
  const base: TesseraSnapshot = { ...seed, items: [item], sessions: [] };
  const focus = createActiveFocus(item, start, 'A');
  const stop = (minutes: number): TesseraSnapshot => {
    const now = start + minutes * MIN;
    const session = finalizeFocusSession(focus, item, false, now);
    return {
      ...base,
      updatedAt: now,
      items: [{ ...item, loggedMin: minutes, updatedAt: now }],
      sessions: [session],
    };
  };
  const [a, b] = [stop(3), stop(5)];
  const onB = mergeSnapshots3Way(base, b, a).merged;
  const onA = mergeSnapshots3Way(a, a, onB).merged;
  for (const { items, sessions } of [onA, onB]) {
    assert.equal(items[0]!.loggedMin, 5);
    const live = sessions.filter(s => !s.deletedAt);
    assert.deepEqual(
      live.map(s => s.actualMinutes),
      [5]
    );
  }
  assert.deepEqual(
    mergeSnapshots3Way(onB, onB, onA).merged.sessions,
    onB.sessions
  );

  // Another focus on the same todo is a session of its own.
  const later = finalizeFocusSession(
    createActiveFocus(item, start + 60 * MIN, 'A'),
    item,
    false,
    start + 64 * MIN
  );
  const more = { ...onA, sessions: [later, ...onA.sessions] };
  const { merged } = mergeSnapshots3Way(onA, more, onB);
  assert.equal(merged.items[0]!.loggedMin, 9);
});
