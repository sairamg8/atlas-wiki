> **Checked on 24 December 2026.** All tests were run a second time and the code behind every finding was read. IDs in RESULTS.md: findings 1 to 11 are T8 to T18.

# Todos bug hunt, 24 December 2026

Checked at `bb2971a574`. 11 findings: 6 medium, 5 low. 10 are reproduced with tests, 1 is read. No high finding.
Tracked files are untouched.

Paths are relative to `packages/frontend/`. TM = `tessera-module/src`, TC = `tessera-core/src`.
Specs: `.atlas-sync/resume/bug-hunt-2026-12-24/todos/`. They assert the correct behaviour, so a failing test is the
bug. Names starting with BUG fail, names with CONTROL pass. Run with Node 22 (with the default Node 26,
`localStorage` is missing and the editor and workspace specs fail in their setup):

    PATH=~/.nvm/versions/node/v22.24.0/bin:$PATH .atlas-sync/resume/bug-hunt-2026-12-24/t.sh todos

"Carried" below means: moved to Today by the morning carry-forward, which is on by default.

## 1. MEDIUM: Repeat set on a carried todo follows the old day, not the day the menu shows

- **Where:** `TM/components/TodoRepeatRow.tsx:38-44`, `TC/todoRepeat.ts:42` (`chosenDate`).
- **Trigger:** A todo was due on Monday. On Wednesday it shows under Today as "Carried". Open it, choose Repeat:
  "Every Wednesday", save, and complete it.
- **User sees:** The todo comes back on Monday. In the same way "Monthly on day 20" comes back on the 18th. Clicking
  "Today" in the editor does not help, because the due date is already today and the old day is kept
  (`ZenDueDateRow.tsx`, `clearCarried`). The other way round, the editor calls an existing Monday todo
  "Every Wednesday" while it is carried, but the list row says "Every Monday".
- **Evidence:** REPRODUCED, `editor.spec.tsx`, with the real editor and the real save action.
  `expected 'Every Wednesday' to be 'Every Monday'` (label against real next date) and
  `expected '2027-02-18' to be '2027-02-20'`. Both controls with a todo that was not carried pass.
- **Cause:** `setRepeat` clears `carriedFromDate` only when it also changes the due date. The label uses `dueDate`,
  the series uses `carriedFromDate`.
- **Fix:** When a weekly or monthly rule is newly chosen, also clear `carriedFromDate`. For a todo that already
  repeats, build the labels from `carriedFromDate ?? dueDate`, as `TodoRow` does.

## 2. MEDIUM: An empty workspace shows the todos of all workspaces

- **Where:** `TM/hooks/useWorkspaceData.ts:22-29`, called with the raw snapshot in `TM/hooks/useTodosFocus.ts:145`.
- **Trigger:** Have two Atlas workspaces, one of them without any todo. In Todos, pick the empty one in the
  workspace menu.
- **User sees:** The menu says "Home (0)", but the list shows every todo of every workspace. After the first todo is
  added there, the list suddenly shrinks to that one. Completing or editing "in Home" changes other workspaces' todos.
- **Evidence:** REPRODUCED, `workspace.spec.ts`, with the real TodosProvider and screen model.
  `BUG wsB: expected [ 'Work todo' ] to deeply equal []`. The control for the workspace that has the todo passes in the
  same test.
- **Cause:** An Atlas workspace is stored in the snapshot only once it holds something
  (`includeReferencedWorkspaces`). An unknown ID falls back to "All". The menu uses `displaySnapshot`, which knows it.
- **Fix:** Give `useWorkspaceData` the workspace list of `displaySnapshot`.

## 3. MEDIUM: "Done" or "Snooze" on a phone notification is ignored for a todo carried more than once

- **Where:** `TM/hooks/useReminderActions.ts:31-35`, the `current` check
  (`date >= item.dueDate || date === item.carriedFromDate`).
- **Trigger:** A todo is due on the 13th at 22:00 and is not done. On the 14th it is carried and alerts again at 22:00.
  On the morning of the 15th open Atlas (it is carried again), then press Done on the notification still in the shade.
- **User sees:** The notification goes away as if it worked. The todo stays open and alerts again in the evening.
- **Evidence:** REPRODUCED, `alerts.spec.ts`, "Done on last night's notification ... BUG two missed days":
  `expected 'todo' to be 'done'`. With one missed day it passes. IDs and carried dates come from the real functions.
  That the notification of a single alert stays in the shade is read: `TaskReminders.kt`, `sync`, cancels only those
  with `everyMin > 0`.
- **Cause:** The alert has the date of the 14th. The due date is now the 15th and `carriedFromDate` still says the 13th.
- **Fix:** Accept every date from `carriedFromDate` on. For a repeating todo, `completeRepeating` must then treat such
  a date like the carried one, or it skips today.

## 4. MEDIUM: "Ring until done" stops at midnight from the second evening on

- **Where:** `TM/services/taskReminders.ts:53-54`, `alertDates` ("Carried to today at midnight while still ringing").
- **Trigger:** A todo at 22:00 with "Every 5m until done", daily or without repeat, was missed yesterday and is carried
  to today. It rings from 22:00. Todos is open at midnight, or is opened later that night.
- **User sees:** The ringing stops without Done or Snooze, and starts again only at 22:00. The first evening works.
- **Evidence:** REPRODUCED, `alerts.spec.ts`, "ring until done goes on past midnight: BUG second evening", for a daily
  and a plain todo: `expected false to be true`. Both first-evening controls pass.
- **Cause:** The alert of the previous day is kept only under `carriedFromDate`. That is the first missed day, now over
  24 hours old, so it is filtered out. Yesterday itself is in no list.
- **Fix:** For a carried todo, also list the day before `dueDate` when it is not before `carriedFromDate`. The end rule
  already lets the next date take over.

## 5. MEDIUM: Ctrl+S in the editor drops a subtask that was typed but not confirmed

- **Where:** `TM/components/TodoStepsField.tsx:15,63` (own `text` state, added on Enter or blur),
  `TM/components/useZenSheetDraft.ts:190-195` (save signal).
- **Trigger:** Open a todo, type into "Add a subtask and press Enter", press Ctrl+S.
- **User sees:** The editor closes and says "Saved". The subtask is gone, without a warning.
- **Evidence:** REPRODUCED, `editor.spec.tsx`, "a typed subtask is saved: BUG Ctrl+S":
  `expected undefined to deeply equal [ 'Balcony too' ]`. The control with the Save button passes.
- **Note:** New in `62b988f45e`. Before it, "Add Step" made a row that was part of the draft at once. A typed but
  unconfirmed tag is already saved in this case (`normalizeZenDraft`).
- **Fix:** Blur the active field before the shortcut saves and wait for that update, or keep the text in the sheet as
  `tagInput` is.

## 6. MEDIUM: A file attached just before saving is lost

- **Where:** `TM/components/zen/useZenMediaHandlers.ts:107`, `handleFilesSelected`:
  `if (!isOpenRef.current || draftRef.current?.id !== targetDraftId) return;`
- **Trigger:** In the editor choose "+ Add File", pick a photo or a large file (up to 25 MB), and press "Save & Close"
  while it is still being read.
- **User sees:** The todo is saved without the attachment and without a message. Nothing on screen says the file is
  still loading: `mediaBusy` is set only for the native camera and picker.
- **Evidence:** REPRODUCED, `editor.spec.tsx`, "a picked file is saved: BUG save at once":
  `expected [] to deeply equal [ 'receipt.jpg' ]`, with a 3 MB file. The control that waits before saving passes. How
  long the reading takes on a real phone was not measured.
- **Fix:** Set `mediaBusy` while files are read, and let Save wait for them or be disabled.

## 7. LOW: Done on a ringing notification does not stop the alarm for the next day while the app is closed

- **Where:** `apps/android/App/app/src/main/java/app/affine/pro/focus/TaskReminders.kt:141`, `press`.
- **Trigger:** A todo without repeat rings every 5 minutes since 22:00. In the morning open Atlas (the todo is
  carried), leave it, and let Android end the app. Press Done on the next ring. Do not open Atlas again that day.
- **User sees:** At 22:00 the todo rings again every 5 minutes, although it was marked done.
- **Evidence:** READ. After the carry the web app hands over two alarms for the one todo. The real function printed them
  in `alerts.spec.ts` ("EVIDENCE"): `a|2027-01-14|22:00|0|every5` and `a|2027-01-15|22:00|0|every5`. `press` removes one:
  `store(ctx, load(ctx).filterNot { it.id == reminder.id } + listOfNotNull(later))`.
- **Limit:** It stops as soon as Atlas opens and applies the press.
- **Fix:** Tell the phone which alarms belong to the same occurrence, and remove all of those on Done. Later dates of a
  repeating todo must stay.

## 8. LOW: Done on two notifications of a daily todo, newest first, reopens today

- **Where:** `TM/hooks/useReminderActions.ts:27-40`, the loop in `apply`.
- **Trigger:** A daily todo has yesterday's and today's notification in the shade, and Atlas is closed. Press Done on
  today's, then on yesterday's. Open Atlas.
- **User sees:** The todo is open again for today.
- **Evidence:** REPRODUCED, `alerts.spec.ts`, "Done on two daily notifications ... BUG today first":
  `expected '2027-01-15' to be '2027-01-16'`. In the order yesterday, today it passes.
- **Cause:** `snapshotRef` changes only with the next render. The second press is checked and computed against the todo as
  it was before the first one, and overwrites its date.
- **Fix:** Apply the presses sorted by alert date, or work on the updated item within the loop.

## 9. LOW: Snooze of a single alert is lost at midnight

- **Where:** `TM/services/taskReminders.ts:53-54`, `alertDates`: the carried date is listed only with `alertEveryMin`.
- **Trigger:** A todo is due at 23:55 with "Ring once". Press Snooze 10 min at 23:56, with Todos open over midnight.
- **User sees:** No alert at 00:06. The next one comes at 23:55 the following night.
- **Evidence:** REPRODUCED, `alerts.spec.ts`, "BUG snooze of a single alert over midnight": expected 00:06 on the 15th,
  received 23:55 on the 15th. The control at 23:40 passes, and so does the snoozed todo before the carry.
- **Fix:** Also list the carried date while `snoozedUntil` is still to come.

## 10. LOW: A subtask ticked on another device stays ticked on the next date

- **Where:** `TC/itemMergeFields.ts:159`, `mergeById3Way` for `items`.
- **Trigger:** A weekly todo with two open subtasks is on two devices. The phone ticks one while offline. The desktop
  completes the todo. Then the phone syncs.
- **User sees:** Next week's todo starts with that subtask already ticked.
- **Evidence:** REPRODUCED, `merge.spec.ts`: `expected [ false, true ] to deeply equal [ false, false ]`, with the same
  result in both merge directions.
- **Fix:** When one side moved a repeating todo to its next date, take the `done` flags of that side.

## 11. LOW: Search leaves its matches hidden when their group was collapsed

- **Where:** `TM/components/TodosView.tsx:72-78`, `isOpen`. The comment there says "While filtering, open every group that has
  a match".
- **Trigger:** Collapse "Today", then search for a todo of today, or filter by its priority.
- **User sees:** Only the closed "Today" heading with a count, not the match.
- **Evidence:** REPRODUCED, `view.spec.tsx`, "BUG Today was collapsed": `expected null not to be null`. The control with
  Today open passes.
- **Fix:** Ignore the stored open or closed state while filtering, or keep a separate one for the filtered list.

## Checked and found sound

By reading the code, except the merge cases, which ran in `merge.spec.ts`.

- **Dates:** month ends, 31 to 28 February and back, leap days, clock changes (calendar dates, not hours), overdue
  todos, completion before the due date, completion just after midnight from yesterday's alert.
- **Real 3-way merge** (`merge.spec.ts` controls): both devices complete the same date and it moves one step; a newer
  carry-forward does not undo a completion; a title edit on the other device survives. The merge gives the same result in
  both directions.
- **Carry-forward** keeps the weekday and day of month of a todo that already repeats.
- **New fields** pass snapshot sanitising, the change check for uploads and the merge field list. Older versions spread
  unknown fields through, so they do not drop them (read, not run with an old build).
- **Undo** right after completing restores date, carried date, day of month and subtasks.
- **Desktop `reminders.ts`** (read): done, delete and snooze change the list and close the ringing notification; restart,
  sleep and time zone changes keep the right ring; what was shown is not shown twice.
- **Android** (read): request codes are stored per reminder and do not collide; a snoozed alarm replaces the old one; the
  buttons work with the app closed; reboot and time zone changes re-arm. The in-app tone stays off when Android rings.
- **Quick add:** time, alert, repeat, subtasks, tags and notes do not leak into the next todo. "No alert" stays off.
  There is no natural-language parsing. The chosen priority stays for the next todo, as before this commit.
- **Editor:** saving over synced changes, a todo deleted elsewhere, draft recovery, pending tags.
- **Delete** in the editor asks first. There is no Trash, archive or bulk action for todos, so nothing to test there.
- **Shortcuts:** Ctrl+K, Ctrl+S, H and Escape are ignored in the right places, apart from finding 5.

## Not reached

- A real phone, a real desktop notification, a real app window and real Google Drive. Kotlin was only read.
- An old app version running against new data.
- Attachment preview, camera capture, links between todos (Linking), Desk, Constellation and River views.
