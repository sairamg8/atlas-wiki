import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFocusQualityScore,
  countPauses,
  createActiveFocus,
  createInitialSnapshot,
  enterOvertime,
  extendActiveFocus,
  finalizeFocusSession,
  getSessionDaySlices,
  tickActiveFocus,
  toggleFocusPause,
  type ActiveFocusState,
} from '../src/index.ts';

const at = (day: number, h: number, m = 0) =>
  new Date(2026, 11, day, h, m).getTime();
const item = {
  ...createInitialSnapshot(at(1, 9)).items[0]!,
  estimatedMin: 25,
  loggedMin: 0,
  repeat: null,
};
const slices = (focus: ActiveFocusState, end: number) => {
  const session = finalizeFocusSession(focus, item, true, end);
  return getSessionDaySlices(session).map(s => [s.isoDate, s.minutes]);
};

test('time up on one day, more time on the next: each day keeps its own minutes', () => {
  // Time was up at 22:25 on the 21st, answered at 8:00 on the 22nd.
  const timeUp = tickActiveFocus(
    createActiveFocus(item, at(21, 22), 'pc'),
    at(21, 22, 26)
  ).next;
  const answered = at(22, 8);
  const both = [
    ['2026-12-21', 25],
    ['2026-12-22', 10],
  ];
  const extended = toggleFocusPause(
    extendActiveFocus(timeUp, 15, answered),
    answered
  );
  assert.deepEqual(slices(extended, at(22, 8, 10)), both);
  const overtime = enterOvertime(timeUp, answered);
  assert.deepEqual(slices(overtime, at(22, 8, 10)), both);

  // Time up a second time, and again more time a day later.
  const again = tickActiveFocus(extended, at(22, 8, 20)).next;
  const third = toggleFocusPause(
    extendActiveFocus(again, 15, at(23, 9)),
    at(23, 9)
  );
  assert.deepEqual(slices(third, at(23, 9, 5)), [
    ['2026-12-21', 25],
    ['2026-12-22', 15],
    ['2026-12-23', 5],
  ]);
});

test('a pause by hand before the time was up still counts for nothing', () => {
  const paused = toggleFocusPause(
    createActiveFocus(item, at(21, 22), 'pc'),
    at(21, 22, 10)
  );
  const resumed = toggleFocusPause(paused, at(21, 23));
  const timeUp = tickActiveFocus(resumed, at(21, 23, 15)).next;
  const more = toggleFocusPause(
    extendActiveFocus(timeUp, 15, at(22, 8)),
    at(22, 8)
  );
  assert.deepEqual(slices(more, at(22, 8, 10)), [
    ['2026-12-21', 25],
    ['2026-12-22', 10],
  ]);
  assert.equal(countPauses(more.interruptions), 1);
});

test('the wait after the time was up is not a pause of the user', () => {
  const timeUp = tickActiveFocus(
    createActiveFocus(item, at(21, 22), 'pc'),
    at(21, 22, 25)
  ).next;
  const more = toggleFocusPause(
    extendActiveFocus(timeUp, 15, at(22, 8)),
    at(22, 8)
  );
  assert.equal(countPauses(more.interruptions), 0);
  assert.equal(computeFocusQualityScore(2400, 2400, more.interruptions), 100);
  // Answered at once: nothing to remember.
  const atOnce = toggleFocusPause(
    extendActiveFocus(timeUp, 15, at(21, 22, 25)),
    at(21, 22, 25)
  );
  assert.deepEqual(atOnce.interruptions, []);
});
