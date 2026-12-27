> **Checked on 23 December 2026.** All 13 tests were run a second time: 12 fail for the stated reason, the control passes. The code was read for every finding. Finding 3 is the same bug as desktop finding 2. IDs in RESULTS.md: T1 to T7.
>
> **Fixed since:** finding 1 in `c94d853060`, finding 2 in `f6441a0013`, finding 3 in `79f7efc1d0`, 4 in `fd00b2c81d`, 6 in `a897911c4c`.

TODOS MODULE BUG HUNT: 7 findings, 6 reproduced and 1 traced. No tracked file changed; git status is clean.

Paths below are relative to <repo>/packages/frontend unless absolute.
Specs are in <repo>/.atlas-sync/resume/bug-hunt-2026-12-23/todos/ (git-ignored).
Run from the repo root with Node 22:
CI=1 node_modules/.bin/vitest run <name> --config .atlas-sync/resume/bug-hunt-2026-12-23/todos/vitest.config.ts --maxWorkers=2
Each spec asserts the CORRECT behaviour, so a failing test is the bug. Exception: the "fast" case in attachment.spec.ts is a control and passes. My config sets `server.watch: null`, because the first run died on ENOSPC (system file-watcher limit).

1. HIGH: The daily carry-forward beats real edits made on another device. A deleted todo comes back, and a rescheduled todo returns to Today.

- Where:
  - tessera-core/src/todoCarryForward.ts:21-26 stamps `updatedAt: nowTs`.
  - tessera-module/src/hooks/useTodosLifecycle.ts:66-84 runs it.
  - tessera-core/src/itemMerge3Way.ts:145-186 (delete vs edit) and 213-216 let the newer `updatedAt` win.
  - `protectCompletedFromRollover` (itemMergeFields.ts:198) covers only completed todos.
  - The "pull first" gate `initialCloudSyncSettled` (useTodosSync.ts:145-161) is set once per app run. It is also set when that first sync fails or the app is offline.
- Trigger: the laptop has Todos open and holds a todo due 22 Dec. It sleeps at 18:00. At 20:00 the phone deletes the todo or moves it to 25 Dec. The laptop wakes next morning, rolls the todo to 23 Dec before the pull finishes, then uploads. Both clocks are correct, so this is not the known fast-clock issue.
- User sees: the deleted or rescheduled todo is back under Today, on all devices.
- Evidence: REPRODUCED.
  - rollover.spec.ts mounts the real TodosProvider and useTodosModel against an in-memory Drive. Output: "deleted Drive now: 2026-12-23 carried 2026-12-22 deletedAt undefined writes 1" and "moved to 25 Dec Drive now: 2026-12-23".
  - pure.spec.ts B1-B3 show the same at merge level, including a cleared due date.
- Fix: in the merge, if one side differs from base only by a carry-forward (`dueDate`, `carriedFromDate`, `updatedAt`) and the other side changed or deleted the todo, take the other side. Pulling before each day's rollover narrows the window but does not cover offline starts.

2. HIGH: One attachment that needs more than 20 s to upload stops all todo sync, in both directions, on every retry.

- Where:
  - atlas-shared/src/sync/resilientFetch.ts:12 sets a default `timeoutMs = 20_000`.
  - atlas-shared/src/drive.ts, `createDriveAuthedFetch` (about line 157), never overrides it.
  - tessera-module/src/services/driveSyncBlobs.ts:87 uploads the whole file in one POST, and line 152 rethrows the failure.
  - tessera-module/src/services/driveSync.ts:232 and 269 await that before the merge result is returned or the todo file is written.
- Trigger: files up to 25 MB are accepted. By my arithmetic a 10 MB file is about 13.4 MB as base64, which takes about 27 s at 4 Mbit/s upload.
- User sees: "Request timed out", new todos from the phone never arrive, and local edits never upload. The error is classed as "network", and two in a row mark the app offline (reachability.ts:160-171; that last step is traced, not run).
- Evidence: REPRODUCED at syncWithGoogleDrive level with a simulated slow upload, attachment.spec.ts. Output: `"uploadMs":27000,"started":3,"outcomes":["FAILED Request timed out -> network", x3],"todoFileWrites":0`. The 5 s control syncs normally.
- Fix: give attachment transfers a timeout scaled to size (or resumable upload). Also do not let one failed attachment block the todo merge and upload: record the failure and retry the attachment separately.

3. HIGH: Desktop reminders fire late by the length of a laptop sleep, or never.

- Where: apps/electron/src/main/tessera-focus/reminders.ts:56-76. It uses one long `setTimeout` per reminder. On Linux, Node timers use the monotonic clock, which stops during suspend. Nothing re-arms on resume: `powerMonitor` is used only for battery state. Line 60 also skips reminders already past, and tessera-module/src/services/taskReminders.ts:42 leaves them out of the next list.
- Trigger, late: reminder for 09:00, set at 22:00. Lid closed 23:00, opened 08:30.
- Trigger, never: after wake, any todo change once the reminder time has passed replaces the list, and the unshown reminder is dropped.
- User sees: the 09:00 reminder at 18:30, or no reminder. The in-app fallback runs only while the Todos screen is open.
- Evidence: REPRODUCED with a simulated suspend (wall clock moved, timers not), not a real one. reminders.spec.ts: "A1 fired at Wed Dec 23 2026 18:30:00"; A2 "expected to be called 1 times, but got 0 times".
- Same pattern, traced only: the focus and break alarms in tessera-focus/index.ts:69 and 86.
- Fix: on `powerMonitor` 'resume', re-arm from the stored list and show recently missed reminders. Alternatively cap each wait at 30-60 s. When the list is replaced, show entries that came due but were never shown, as Android's `showMissed` does. Take care not to show ones whose todo was completed or deleted.

4. MEDIUM: Pausing or resuming a focus from the sidebar, with the Todos screen closed, is undone.

- Where: tessera-module/src/services/focusRemote.ts, `toggleFocusFromShell`, writes localStorage and dispatches `FOCUS_CHANGED_EVENT`. Only the sidebar (core/src/components/root-app-sidebar/todos-focus-timer.tsx) listens. The always-mounted TodosProvider does not (useCrossTabSync.ts:163-164; `storage` events do not fire in the same window). It then writes its stale focus back at useNativeFlushBridge.ts:81 on blur, hide or close.
- Trigger: start a focus, leave Todos, press Pause in the sidebar, switch to another window.
- User sees: the timer is running again and the pause is counted as focus time. The desktop alarm was already cancelled by the pause, so it may not ring (that last point is traced).
- Evidence: REPRODUCED, focus.spec.ts: {"before":true,"afterPause":false,"provider":true,"afterBlur":true}.
- Fix: listen for `FOCUS_CHANGED_EVENT` in useCrossTabSync and run the existing `FOCUS_STORAGE_KEY` branch.

5. MEDIUM, may be a product decision: Switching Google account uploads account A's todos into account B's Drive.

- Where: tessera-module/src/hooks/useOAuthStartupProbe.ts:18-45. `resetSyncForAccount` clears only the sync checkpoint and keeps the local snapshot. The next sync merges with a null base and uploads automatically.
- Trigger: sign out of A, sign in to B on the same device.
- User sees: both accounts' todos mixed, on this device and in B's Drive, with no question asked.
- For comparison, the workspace side stops sync on sign-out and keeps data local (core/src/components/gdrive-auto-sync/pull-workspaces.ts:246). I found no document or test saying the Todos merge is intended.
- Evidence: REPRODUCED with fake accounts, account.spec.ts: G drive B ["A private todo","B todo"] writes 1. The spec starts with A's saved state and B signed in; it does not click through sign-out.
- Fix: remember the last non-null account. When a different one signs in, ask whether to merge or start from that account's Drive before the first upload.

6. MEDIUM: Saving an open todo editor drops subtasks and tags that synced in while it was open.

- Where: tessera-module/src/hooks/zenDraftNormalize.ts:53-63. A changed field replaces the latest value whole, including lists.
- Trigger: open a todo, tick a subtask. Meanwhile the phone adds a subtask and it syncs in. Press Save.
- User sees: the phone's subtask is gone, and the save then syncs that loss everywhere. Attachments follow the same path (traced).
- Evidence: REPRODUCED at function level, pure.spec.ts D: expected [ 's1' ] to deeply equal [ 's1', 's2' ]; tags expected [ 'laptop', 'x' ] to deeply equal [ 'laptop', 'phone', 'x' ].
- Fix: for `items`, `attachments` and `tags`, use the existing `mergeById3Way` / `mergeTags3Way` with (base, draft, latest).

7. LOW: Once the snapshot no longer fits in localStorage, removed tags return after a restart.

- Where: tessera-module/src/hooks/persistenceHydration.ts:71-79 merges the stale localStorage copy with the newer IndexedDB copy using a null base, and tags are then unioned. services/clientStorageSnapshot.ts `saveSnapshot` leaves the old copy in place when the write fails.
- Trigger: a few inline photos (files up to 1.5 MB are stored inside the snapshot) push it over the roughly 5 MB limit. Remove a tag, restart.
- Evidence: REPRODUCED at function level, pure.spec.ts E: expected [ 'work' ] to deeply equal []. Reaching the quota in the real app is TRACED.
- Related, TRACED only: in the same state a second desktop tab gets no `storage` event, so its next save can overwrite newer edits in IndexedDB.
- Fix: remove the localStorage copy (or mark it stale) when a write fails, so IndexedDB is used alone.

CHECKED AND FOUND SOUND

- Merge: one-sided deletes and restores, delete/delete, completed vs carry-forward, whiteboards, duplicate task keys.
- Edits made during an upload are merged again, Drive revisions are re-checked before writing, and corrupt or duplicate Drive data is rejected.
- Dates: month ends, DST and midnight use local calendar dates. There is no repeating-todo feature.
- In-app reminder de-duplication, default reminder, focus countdown and session undo, editor draft recovery.
- An IndexedDB open failure does not overwrite data with a blank snapshot. Coordinator and reachability timers and listeners are cleaned up.
- Android TaskReminders.kt: missed reminders are shown, and each fires once.
- Dropped theories: subtask reordering (no UI for it), Android native-capture attachments without a hash (that plugin does not exist in Atlas).
- An early run of the account test showed B's own todo vanishing from Drive. I traced it to a leftover sync from the previous test writing into the fake Drive. It is not an app bug; the tests are now in separate files.

NOT REACHED

- Real suspend, real Drive, and any live UI check.
- Fully reading ConflictOverlay, WhiteboardView, DeskPanel, WorkspaceTabs, backup export, media storage settings, audio and alarm preview, and Android's Java focus service.
