# Atlas bug hunt · 23 December 2026

Branch `atlas` at `5ca3998270`. The request was to hunt for bugs and to check the AFFiNE update pipeline, also without AFFiNE branding.

**State: the nine high findings are fixed** in commits on `atlas`, each with regression tests. **All 22 medium findings are fixed** the same way (24 December). **A2 and the low findings are fixed too** (24 December, evening): the commits are in [KNOWN-BUGS.md](../KNOWN-BUGS.md), with the bugs that are still open. Line numbers below and in the reports belong to `5ca3998270`.

- Branding and update pipeline: [PIPELINE.md](PIPELINE.md)
- Full reports with steps, evidence and fixes: [desktop](reports/desktop.md), [Android](reports/android.md), [canvases and folders](reports/canvas.md), [Todos](reports/todos.md), [Drive sync](reports/drive.md)

Test files, logs and the rename patch are not in Git. They are in `.atlas-sync/resume/bug-hunt-2026-12-23/` on the development machine.

## Summary

56 separate findings: 9 high, 1 crash that only affects Android 7, 22 medium, 24 low. 42 are reproduced with tests, 14 come from reading the code.

"Reproduced" means the project's real code ran in a test against a simulated Drive, clock or phone bridge. Nothing ran on a real phone, in a real app window, through a real laptop sleep or against the real Google Drive.

## High: fixed on 23 December 2026

| ID     | What went wrong                                                                                                                                                           | Where                                                                                            | Fixed in     |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------ |
| **C1** | Two devices put the same folder in Trash. Trash then shows a second row, "Untitled folder". Deleting that row for good destroys the canvases or docs of the real folder.  | `core/src/desktop/pages/workspace/trashed-folders.tsx:89`                                        | `dd6da4fef4` |
| **C2** | A doc linked in two trashed folders is destroyed when either folder is deleted for good, even from a row that says "0 docs".                                              | same handler, lines 89-95                                                                        | `dd6da4fef4` |
| **T1** | The morning carry-forward beats changes from another device. A todo deleted on the phone comes back, and one moved to Friday returns to Today, on all devices.            | `tessera-core/src/todoCarryForward.ts:21-26`, `itemMerge3Way.ts:145-216`                         | `c94d853060` |
| **D4** | A Drive attachment that needs more than 45 s to upload never arrives. The upload restarts from zero without end and uses data each time. At 2 Mbit/s that is about 11 MB. | `nbstore/src/impls/gdrive/drive-request.ts:89-95`                                                | `d9559ed043` |
| **T2** | A Todos attachment that needs more than 20 s to upload stops all Todos sync, in both directions. Files up to 25 MB are accepted.                                          | `atlas-shared/src/sync/resilientFetch.ts:12`, `tessera-module/src/services/driveSync.ts:232,269` | `f6441a0013` |
| **U1** | The Update button builds and publishes with old packages and an old native module. It will show with the first AFFiNE release that changes a dependency.                  | `tools/atlas/update-and-publish.sh:51-65`                                                        | `42c7a68529` |
| **E2** | Desktop reminders come late by the length of a laptop sleep, or never. They are also lost if they came due while the app was closed. Todos finding 3 is the same bug.     | `electron/src/main/tessera-focus/reminders.ts:56-76`                                             | `79f7efc1d0` |
| **A1** | "Complete" pressed on the Android focus notification is lost while the app is in the background. The todo stays open and the time keeps counting.                         | `tessera-module/src/hooks/useTodosPlatform.ts:130-146`, `nativeFocusReconcile.ts:15-20`          | `c589a98e2a` |
| **C3** | Using a canvas as a template turns ordinary pages and journals into canvases. No screen turns them back.                                                                  | `core/src/modules/doc/services/docs.ts:395`                                                      | `28c6decc6d` |

### What the app does now

- **C1, C2:** Deleting a trashed folder for good takes only docs that no other folder in Trash holds. A row without its folder removes just itself. The dialog says how many docs go.
- **T1:** A side that only carried a todo forward counts as unchanged, so a delete or a new date from another device wins. Real edits on that side survive.
- **D4:** Files over 5 MB go to Drive in 4 MiB chunks. After a failure the app asks Drive how much it has and goes on from there. There was a second cause: on the desktop, `electron/src/main/protocol.ts` replaced Google's list of allowed methods with one that lacked `PUT`, which these uploads need. So no workspace file over 5 MB ever arrived from the desktop, however fast the line.
- **T2:** A request gets 20 s plus the time its body needs at 32 KB/s. A failed attachment no longer stops the todos. It waits 1, 2, 4 and up to 30 minutes for its next try, "Sync now" tries it at once, and the sync status shows the file name and the real error.
- **U1:** `scripts/atlas-release.mjs` installs the packages, generates the templates and builds the native module of the commit before it builds the apps. It stops if one step fails.
- **E2:** Alarms look at the clock at least once a minute. A reminder missed in the last 24 hours shows once if its todo is still open.
- **A1, A3:** A press on "Complete" or "Pause" in the notification is kept while the app is in the background, and counts from the moment of the press.
- **C3:** A page or journal made from a canvas template stays a page.

### Limits of the fixes

- Google Drive, the clock, laptop sleep and the phone were simulated. Nothing ran on a real phone or against the real Drive (open task #493).
- The fixes reach installed apps only with a new build.
- **C3:** Pages that already turned into canvases stay canvases.
- **D4:** The app forgets a half-finished upload when it restarts and starts that file again. A connection that dies inside a chunk is noticed after about 3 minutes.
- **T2:** Todo changes wait while an attachment transfers, about 70 s for 25 MB at 4 Mbit/s. If the line goes dead without an error, they wait until the time limit, 18 minutes for 25 MB. After a restart every attachment is compared with Drive at once, also one that was still waiting for its next try.
- **E2:** The first start after the update can repeat reminders of the last 24 hours once. A todo completed on another device during the sleep can still show before Drive has synced.

## Medium: 21 of 22 fixed by 24 December 2026

| ID  | What went wrong                                                                                                                                        | Status                                                     | Fixed in     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- | ------------ |
| D8  | When Google ends the sign-in, the app stays "signed in" with an error and never asks for a new sign-in. Desktop and Android.                           | reproduced on the Android code; same check read on desktop | `5ebfd71648` |
| D5  | A workspace whose Drive listing takes more than 15 s never connects.                                                                                   | reproduced                                                 | `b09c2456be` |
| D6  | One upload that keeps failing, for example with a full Drive, stops all other notes from downloading.                                                  | reproduced, with control                                   | `d095a1a3a3` |
| D7  | One note file that cannot be downloaded blocks new attachments from other devices.                                                                     | reproduced                                                 | `d095a1a3a3` |
| D3  | Deleting unused attachments in Settings does nothing on Drive. They come back when the workspace opens again.                                          | reproduced                                                 | `98e7708a71` |
| D1  | After a switch to another Google account, existing attachments are never uploaded there. Other devices show missing images.                            | reproduced                                                 | `98e7708a71` |
| D2  | An edit made on account B does not reach account A after switching back, although both devices say "synced". It heals with the next edit of that note. | reproduced, with control                                   | `98e7708a71` |
| T4  | Pause or resume from the sidebar is undone when Todos is closed and the window loses focus.                                                            | reproduced                                                 | `fd00b2c81d` |
| T5  | Signing in to another Google account uploads the first account's todos into it without asking. Notes workspaces did the same.                          | reproduced                                                 | `e67b9cf2d0` |
| T6  | Saving an open todo editor drops subtasks and tags that synced in meanwhile.                                                                           | reproduced                                                 | `a897911c4c` |
| E1  | Every tab runs its own updater. The password prompt returns after Cancel, or two prompts open at once.                                                 | reproduced                                                 | `759e0101cb` |
| E3  | The whole app update must download within 5 minutes. 174 MB needs about 4.6 Mbit/s. Slower lines can never update.                                     | reproduced                                                 | `8f6fa115ab` |
| E4  | Quitting in the wrong few milliseconds corrupts the settings file or loses the last change.                                                            | reproduced inside that window; not how often it happens    | `a46b976e06` |
| A3  | Pause from the Android notification can come back as running overtime.                                                                                 | reproduced                                                 | `c589a98e2a` |
| A4  | Android notification buttons do nothing while another page is open.                                                                                    | reproduced in part                                         | `3c052b323a` |
| A5  | Back does nothing while a Todos dropdown is open on Android.                                                                                           | reproduced                                                 | `9afbfe7050` |
| A6  | Android reminders ring at the wrong hour after a time zone change.                                                                                     | reproduced for the app half                                | `d8a28895a6` |
| A7  | A web page embedded in a note can call Atlas's native Android functions: cancel reminders, stop the timer, replace the tone. No access to notes found. | read in the code                                           | `61cd60819d` |
| C4  | Copy as Markdown damages plain text and code: `my_file_name.ts` becomes `my\_file\_name.ts`, and links break.                                          | reproduced                                                 | `eda4aa8004` |
| C5  | Two devices move two canvas folders into each other: both folders vanish. The canvases stay, at the top level.                                         | reproduced, with control                                   | `ef884f523f` |
| C6  | A trashed doc can be missing from the Trash page.                                                                                                      | reproduced, with control                                   | `673928b182` |
| C7  | In split view, Ctrl+A can select the other list.                                                                                                       | reproduced                                                 | `165a148a60` |

### What the app does now

- **D1, D2:** The app notes which Drive folder a finished transfer belongs to. After a switch to another account it compares notes and attachments with that account's folder.
- **D3:** Deleting an unused attachment for good also deletes it on Drive. Without a connection the app remembers it and deletes the file at the next start or sync.
- **D5:** The 15 s limit counts from the last answer of Drive, not from the start.
- **D6, D7:** A note that cannot be sent or read waits 5 s to 5 minutes for its next try. Everything else goes on.
- **D8:** The app asks for a new sign-in and shows Google's text.
- **T4, T6:** Todos takes over a pause made in the sidebar. Saving the editor merges subtasks, tags and attachments entry by entry.
- **T5:** Each Google account has its own todos and workspaces (`e67b9cf2d0`, `4da9b8a57e`). Those of the other account stay on the device, hidden, and come back when it signs in again. After signing out, the data of the last account stays on screen. The first account that signs in takes what was made before. A sign-in without an address fails (`abe3ea4eeb`). Limit: a workspace that the old bug already uploaded to a second account shows in both, because it is on both Drives. Deleting it in one account leaves the other one alone.
- **E1:** All tabs share one install, and a refused password prompt is remembered until the next start.
- **E3:** The update download stops only after 60 s without any data.
- **E4:** Each write of the settings has its own temporary file, and an older save never replaces a newer one.
- **A4:** Pause, Continue and Complete work on every page. Presses from the background count first.
- **A5:** Back closes the open dropdown.
- **A6:** Android moves the saved alarms when the time zone changes, also while the app is closed.
- **A7:** Embedded pages see a locked object. WebView gives the key only to the app's own page.
- **C4:** Plain paragraphs and one code block copy as they are. Everything else still copies as Markdown.
- **C5:** One folder of the pair shows at the top level with the other inside, and both can be moved again.
- **C6, C7:** Trash looks at what a folder holds now. Ctrl+A belongs to the active side, and a doc in two groups counts once.

### Limits of these fixes

- **Checked on an Android 15 emulator:** A7 (the app page has the functions, an embedded page does not) and that the phone runs the A6 code on a time zone change. That change was from GMT to London, which have the same time in December, so the shift itself is only covered by a unit test. All the rest ran in tests only.
- **D1, D2:** Notes that an earlier account switch already left different heal with their next edit.
- **D3:** A deletion made while signed out of Google is not sent later.
- **D6:** A note that never downloads can still restart the whole sync of its workspace.
- **A4:** A press before the app has loaded its todos is lost.
- **A6:** The desktop app corrects its reminders when its window gets the focus, not before.
- **A7:** Needs WebView 83 (2020) or newer. An older one gets no alarms and reminders.
- **C5:** A pair without any canvas inside stays hidden. The docs' Folders can have the same bug; that was not looked at.

**A2** stands apart: on Android 7.0 and 7.1 the app would crash at every start (`NetworkWatcher.kt:41`). Read in the code. The lowest version is Android 8 since `32d3641c83`.

## Low: fixed on 24 December 2026

- **Desktop:** E5 a failed install is never announced · E6 the AFFiNE updates panel stays on "Checking…" after a power loss · E7 partial downloads are never deleted · E8 "Not now" in Settings does not close the prompt · E9 a double click on Google sign-in can show a dead code · E10 the restart after an update skips saving the last second (read) · E11 an app started minimized asks Drive every 5 s instead of 30 s (read) · E12 the packages register the wrong link type (read).
- **Android:** A8 the tone preview is cut off · A9 a stray "Deep Focus" notification stays (read) · A10 a cancelled installer opens again every 6 hours · A11 "Allow Alerts" is dead after two refusals (read) · A12 "App Info" does nothing (read) · A13 a reboot drops a running focus alarm (read) · A14 old update files are never deleted (read).
- **Canvas and navigation:** C8 Alt+Up/Down can move the caret into a hidden note · C9 "Open account settings" opens an empty page (read) · C10 Ctrl+W replaces a single pinned tab with Home (read).
- **Todos and Drive:** T7 removed tags return after a restart when local storage is full (fixed in `2eb345db42`) · D9 a workspace deletion that fails halfway leaves notes on Drive · D10 two installs with the same device ID do not see each other's edits live · D11 a sign-in refresh that never answers stops sync without an error.
- **Update pipeline:** U2 no retry in the app after a failed build (read) · U3 the script can stop without a message (read).

The IDs follow the numbers in the reports: E desktop, A Android, C canvases, T Todos, D Drive, U update pipeline.

## Corrections to the detailed reports

- **C1 and C5, wrong proof:** in `canvas/setup.ts` both test devices create their own empty page list, so merging them loses the canvas at random. The first test in `canvas/trash-ui.spec.tsx` therefore fails even if nothing is deleted. `canvas-check/two-devices.spec.tsx` gives the second device its data by sync, as in the app, and adds a control to each case. The bugs C1, C2, C5 and C6 appear in 5 of 5 rounds, and all controls pass in 5 of 5.
- **D1 and D3** are medium here instead of high: no data is lost on the device that has it.
- **E2 and Todos 3** are one bug, counted once and rated high.

## Limits

- Every test was run a second time, and the code behind every finding was read.
- Findings marked "read" have no test. The Java and Kotlin half of the Android findings was only read.
- Already known and not counted: #492, #496, #565, #566 and the 8 findings of 22 December.
- `docs/atlas/UPDATER-PLAN.md` does not match the code: it says downloads are opt-in and the address can be changed. The app always downloads from the fixed address.

## Repeat the tests

From the repository root with Node 22. The tests assert the correct behaviour, so **a failing test means the bug is there**. In `canvas-check` the controls must pass. In `drive`, the tests in `controls.spec.ts` always pass: they only write values to `drive/controls.out`. D11 is shown there by `"status":"connected","pollError":null,"requestsIn10Min":0`.

On the fixed code the tests of the fixed findings pass, and those of the open findings still fail. These tests of fixed findings fail for another reason:

- A2 in `todos/reminders.spec.ts` and "a todo change after wake" in `electron/reminders.spec.ts` hand over a list without the missed reminder. Since the fix this means that its todo was closed, so nothing is shown. `apps/electron/test/main/tessera-reminders.spec.ts` covers the real case.
- The first test in `canvas/trash-ui.spec.tsx` and "a folder that both devices trashed" in `canvas/sync.spec.ts` fail because of their setup, see the corrections above. `canvas-check` covers both. The second row still shows in Trash, but deleting it removes only itself.
- F3 in `drive` (D3) deletes only the local copy, which is no longer what Settings does. `gdrive/__tests__/remote-copy.spec.ts` covers it.
- "a declined install" in `electron/updater.spec.ts` (E1) replaces the main process, which now remembers the refusal. `atlas-update-download.spec.ts` covers it.
- "a change made while a save is being written" in `electron/storage.spec.ts` (E4) waits for a call the app no longer makes. `json-file.spec.ts` covers it.
- "no handler is left" in `android/focus-replay.spec.ts` (A4) mounts the Todos page without the part around it. `useNativeFocusFallback.spec.ts` covers it.
- The two tests in `canvas/trash-move.spec.ts` and `canvas-check` where a doc leaves a trashed folder (C6) contain a copy of the old filter. `organize/__tests__/folder-tree.spec.ts` covers it.
- `canvas/select-all.spec.tsx` (C7) has no split view around the lists. `use-select-all-shortcut.spec.tsx` covers it.

```bash
H=.atlas-sync/resume/bug-hunt-2026-12-23; for a in drive todos canvas canvas-check electron android; do CI=1 node_modules/.bin/vitest run --config $H/$a/vitest.config.ts --maxWorkers=2; done
```
