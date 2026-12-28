import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeActiveElapsedMs,
  createActiveFocus,
  enterOvertime,
  tickActiveFocus,
  toggleFocusPause,
  type ActiveFocusState,
  type TesseraItem,
} from '@tessera/core';
import { replayPendingNativeFocusActions } from '../src/hooks/nativeFocusReconcile.ts';

const MIN = 60_000;
const T0 = new Date(2027, 0, 15, 9, 0).getTime();
const REOPENED = T0 + 190 * MIN;
const at = (min: number) => T0 + min * MIN;

/** A 25 minute focus started at T0. */
const started = () =>
  createActiveFocus(
    {
      id: 'a',
      workspaceId: 'w',
      estimatedMin: 25,
      loggedMin: 0,
    } as TesseraItem,
    T0,
    'phone'
  );
const replay = (
  focus: ActiveFocusState | null,
  ...actions: [action: string, min: number][]
) =>
  replayPendingNativeFocusActions(
    focus,
    actions.map(([action, min]) => ({ action, atMs: at(min) })),
    'phone'
  );
const loggedMin = (focus: ActiveFocusState | null) =>
  computeActiveElapsedMs(focus!, REOPENED) / MIN;

test('complete stops the countdown at the moment of the press', () => {
  const { next, completeRequested } = replay(started(), ['complete', 10]);
  assert.equal(completeRequested, true);
  assert.equal(next?.running, false);
  assert.equal(loggedMin(next), 10);
  // The time until the app is opened again is not a pause of this focus.
  assert.equal(next?.lastPauseAt, null);
});

test('complete in overtime keeps the overtime up to the press', () => {
  const finished = tickActiveFocus(started(), at(25)).next;
  const { next } = replay(enterOvertime(finished, at(25)), ['complete', 30]);
  assert.equal(loggedMin(next), 30);
});

test('complete ignores what the page counted after the press', () => {
  const ranOut = tickActiveFocus(started(), at(40)).next;
  assert.equal(loggedMin(ranOut), 25);
  assert.equal(loggedMin(replay(ranOut, ['complete', 10]).next), 10);

  const paused = toggleFocusPause(started(), at(5));
  const resumed = toggleFocusPause(paused, at(8));
  const resumedRanOut = tickActiveFocus(resumed, at(60)).next;
  assert.equal(loggedMin(replay(resumedRanOut, ['complete', 18]).next), 15);
});

test('pause ignores what the page counted after the press', () => {
  const ranOut = tickActiveFocus(started(), at(40)).next;
  const { next } = replay(ranOut, ['toggle_pause', 10]);
  assert.equal(next?.running, false);
  assert.equal(next?.remainingSec, 15 * 60);
  assert.equal(loggedMin(next), 10);
});

test('complete after the target was reached logs the planned time', () => {
  const finished = tickActiveFocus(started(), at(25)).next;
  assert.equal(loggedMin(replay(finished, ['complete', 32]).next), 25);
});

test('pause, resume and complete are replayed in order', () => {
  const { next, completeRequested } = replay(
    started(),
    ['toggle_pause', 5],
    ['toggle_pause', 12],
    ['complete', 20]
  );
  assert.equal(completeRequested, true);
  assert.equal(loggedMin(next), 13);
  assert.equal(next?.interruptions.length, 1);
});

test('pause and continue in overtime work without a complete', () => {
  const paused = replay(started(), ['toggle_pause', 10]);
  assert.equal(paused.completeRequested, false);
  assert.equal(paused.next?.running, false);
  assert.equal(loggedMin(paused.next), 10);

  const overtime = replay(started(), ['toggle_pause', 10], ['continue_ot', 11]);
  assert.equal(overtime.next?.running, true);
  assert.equal(overtime.next?.isOvertime, true);
});

test('without a focus nothing is completed', () => {
  assert.deepEqual(replay(null, ['complete', 10]), {
    next: null,
    completeRequested: false,
    completedAt: null,
  });
});

test('a press meant for an earlier focus does not touch the current one', () => {
  const focus = started();
  const { next, completeRequested } = replay(focus, ['complete', -5]);
  assert.equal(completeRequested, false);
  assert.equal(next, focus);
});
