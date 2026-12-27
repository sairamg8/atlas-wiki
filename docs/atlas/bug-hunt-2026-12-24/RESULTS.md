# Atlas bug hunt by feature · 24 December 2026

Branch `atlas` at `bb2971a574`. The request was to hunt for bugs feature by feature, then to fix and retest all of them.

**State: all 39 findings are fixed** in local commits on `atlas`, and so is one more (T20) that showed up in the live check. Each fix except F9, F10, N6 and W7 has a regression test; those four only corrected texts or removed controls without effect. T7 of 23 December is fixed too. Line numbers below are those before the fixes. The installed apps need a new build.

Full reports with steps, evidence and fixes: [Todos](reports/todos.md), [focus timer, sounds and storage](reports/focus.md), [workspaces and settings](reports/workspaces.md), [docs and navigation](reports/docs.md), [the 30 recent fixes](reports/fixes.md)

## Summary

39 separate findings: 2 high, 17 medium, 20 low. 33 are reproduced with tests, 6 come from reading the code.

| Feature                              | High | Medium | Low | IDs                |
| ------------------------------------ | ---- | ------ | --- | ------------------ |
| Todos                                | 0    | 7      | 5   | T8 to T19          |
| Focus timer, sounds, storage         | 1    | 2      | 7   | F1 to F10          |
| Workspaces, settings, Trash          | 1    | 4      | 2   | W1 to W7           |
| Docs, lists, folders, shortcuts      | 0    | 3      | 3   | N1 to N6           |
| Drive attachments and canvas folders | 0    | 1      | 3   | D12 to D14 and C11 |

"Reproduced" means the project's real code ran in a test against a simulated Drive, clock, storage or phone bridge. Nothing ran on a real phone, in a real app window or against the real Google Drive.

Paths are under `packages/frontend/`, except `packages/common/` and `blocksuite/`. The numbers continue those of the [hunt of 23 December](../bug-hunt-2026-12-23/RESULTS.md).

## High: fixed

| ID     | What went wrong                                                                                                                                                                                                                                    | Where                                                         | Fixed in     |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------ |
| **W1** | A file in an "Attachment" column of a database is listed as unused in Settings > Storage. Deleting the unused files destroys it, on Google Drive too. Since `98e7708a71` (D3) this can no longer be undone: before, the file came back from Drive. | `core/src/modules/blob-management/entity/unused-blobs.ts:129` | `4f5b5c7e18` |
| **F1** | Once the todos pass about 5 MB (three photos of 1.4 MB are enough) and two tabs are open, leaving the second tab writes its old todos over the newest edits. Edits that Google Drive does not have yet are lost.                                   | `tessera-module/src/hooks/useNativeFlushBridge.ts:78`         | `2eb345db42` |

W1 was found by two hunters independently. In versions built before the fix, do not use "delete unused" in Settings > Storage if a database has an Attachment column.

## Medium: fixed

| ID  | What went wrong                                                                                                                                               | Where                                                                    | Fixed in     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------ |
| T8  | Repeat set on a carried todo follows the old day. The menu says "Every Wednesday", the todo comes back on Monday.                                             | `tessera-module/src/components/TodoRepeatRow.tsx:38`                     | `c1d05abe28` |
| T9  | A workspace without todos shows the todos of all workspaces.                                                                                                  | `tessera-module/src/hooks/useWorkspaceData.ts:22`                        | `3e0f3e605b` |
| T10 | Done or Snooze on a phone notification is ignored for a todo that was carried more than once.                                                                 | `tessera-module/src/hooks/useReminderActions.ts:31`                      | `c1d05abe28` |
| T11 | "Ring until done" goes silent at midnight from the second evening on.                                                                                         | `tessera-module/src/services/taskReminders.ts:53`                        | `c1d05abe28` |
| T12 | Ctrl+S in the todo editor drops a subtask that was typed but not confirmed with Enter. New in `62b988f45e`.                                                   | `tessera-module/src/components/TodoStepsField.tsx:15`                    | `3e0f3e605b` |
| T13 | A file attached to a todo just before saving is lost without a message.                                                                                       | `tessera-module/src/components/zen/useZenMediaHandlers.ts:107`           | `3e0f3e605b` |
| T19 | After a restart, saving a recovered todo draft drops subtasks, tags and files that synced in. T6 is cured only while the app stays open.                      | `tessera-module/src/components/useZenDraftReset.ts:132`                  | `3e0f3e605b` |
| F2  | A large custom completion tone, and other Todos settings saved with it, are lost when another tab is left. Same cause as F1.                                  | `tessera-module/src/hooks/useNativeFlushBridge.ts:80`                    | `2eb345db42` |
| F3  | Focus minutes count for the day of the click on Complete. A focus from 22:00 to 22:25, completed the next morning, puts 20 of its 25 minutes on the next day. | `tessera-core/src/analyticsBase.ts:83`, `focusSessionFinalize.ts:50`     | `0910a10dc1` |
| W2  | A workspace deleted while signed out of Google comes back after signing in.                                                                                   | `core/src/modules/workspace-engine/impls/gdrive-config.ts:164`           | `24afa76caa` |
| W3  | A favourite folder in Trash stays in Favourites. Deleting it there again breaks its Restore.                                                                  | `core/src/desktop/components/navigation-panel/nodes/folder/index.tsx:73` | `03d6fe8a3a` |
| W4  | "New page" opens nothing, and leaves an empty doc each time, once the page template was deleted for good. AFFiNE's own code.                                  | `core/src/modules/doc/services/docs.ts:335`                              | `e2a475dbe8` |
| W5  | Importing an AFFiNE snapshot that has an AI chat on its canvas drops the canvas blocks after it and reports success.                                          | `blocksuite/framework/store/src/transformer/transformer.ts:612`          | `ba4cf214f7` |
| N1  | A web address with `&` or `_` copied from a doc gets backslashes and no longer works. C4 cured only text without a link.                                      | `blocksuite/affine/foundation/src/clipboard.ts:37`                       | `8aea05b54b` |
| N2  | Delete in All docs also trashes selected docs that a filter or collection has hidden since. They can be restored from Trash.                                  | `core/src/desktop/pages/workspace/all-page/all-page.tsx:174`             | `e818745fd3` |
| N3  | Two devices move two doc folders into each other: both vanish from the sidebar. The docs stay in All docs. The same bug as C5, for docs.                      | `core/src/modules/organize/entities/folder-node.ts:34`                   | `03d6fe8a3a` |
| D12 | A photo added again while offline never reaches Drive if another device deleted it for good meanwhile. New in `98e7708a71`.                                   | `packages/common/nbstore/src/sync/blob/peer.ts:341`                      | `82a479ec19` |

## Low: fixed

- **Todos:** T14 Done on a ringing Android alert leaves the next day's alarm armed while the app is closed (read) · T15 Done on two notifications of a daily todo, newest first, reopens today · T16 Snooze of a single alert is lost at midnight · T17 a subtask ticked on another device stays ticked on the next date of a repeating todo · T18 search leaves its matches hidden in a collapsed group.
- **Focus and sounds:** F4 Complete on a running focus plays no tone · F5 "Auto-start next task" is ignored by Complete in the focus bar · F6 Resume from the sidebar leaves the todo On Hold · F7 a break ended in one tab goes on in another and comes back · F8 the sidebar shows "Focus" or an old name · F9 messages tell the user to export a Todos backup, but no screen can (read) · F10 "Table Rows Per Page" does nothing (read).
- **Workspaces and settings:** W6 "Import workspace" in the command palette gives no sign that it worked (read) · W7 Experimental features still has an AI switch without effect (read).
- **Docs:** N4 one word copied from a heading or list gets Markdown marks and backslashes (partly a product decision) · N5 "Move up" does nothing when the block itself is selected · N6 the listed shortcut "Copy private link" does nothing (read).
- **Drive and canvases:** D13 a permanent delete that waited for the connection removes a file that is in use again · D14 after a full Drive, attachments go on only after a restart or a new attachment · C11 a canvas cannot be moved between two folders that were moved into each other.

Fixed in: T14 to T17 `c1d05abe28` · T18 `3e0f3e605b` · F4 to F8 `0910a10dc1` · F9 `bcc76b15ed` · F10, W7, N6 `e70a93970d` · W6 `f0f75b0ae7` · N4 `8aea05b54b` · N5 `bc466a234f` · D13, D14 `82a479ec19` · C11 `03d6fe8a3a`.

**T20**, found in the live check: the first click on a todo right after adding one did nothing. The quick-add bar closed its options on the mouse press, the list moved up by 38 pixels, and the click landed beside the title. Older than this hunt. Fixed in `4a02910bf8`.

## What the app does now

### Todos

- **T8:** A new weekly or monthly rule counts from the date on screen. "Today" on a carried todo makes today its day.
- **T9:** An empty workspace shows no todos.
- **T10, T11, T14 to T16:** Every alert since the day the user chose counts. Done ends all alarms up to its date, and two presses on one todo become one update. "Ring until done" and a snooze go on after midnight.
- **T17:** The device that completed a repeating todo decides which subtasks are ticked.
- **T12:** Typed text in the subtask field belongs to the draft: every way of saving includes it, closing asks first, and it survives a crash.
- **T13:** Saving waits for picked files ("Waiting for file…"). If one fails, the editor stays open and shows the real error.
- **T18:** Search opens the groups that have matches.
- **T19:** A recovered draft is merged with what synced in since.
- **T20:** The options of the quick-add bar close after the click, not during it.

### Focus timer, sounds and storage

- **F1, F2, T7:** A tab saves only what it changed itself. When the todos no longer fit into the small storage, a mark tells the other tabs, and the next start, to read the large one.
- **F3:** Minutes count for the time the timer ran, also for sessions that are already stored.
- **F4, F5:** Complete plays its tone, and the focus bar starts the next task if that is switched on.
- **F6, F8:** Resume sets the todo to In Progress. The sidebar shows its current name on every page.
- **F7:** Ending, pausing or extending a break reaches the other tabs.
- **F9:** The messages say what to do when the storage is full, without naming a backup. An unused export exists in the code; no screen was added for it.
- **F10:** The setting is gone.

### Workspaces, docs and folders

- **W1:** A file is in use when its key appears anywhere in the live content of a stored doc: table cells, links, canvases, icons, docs in Trash.
- **W2:** A delete made while signed out waits for the account that was signed in last. Another account gets nothing.
- **W3:** A folder in Trash does not show in Favourites, and is back there after Restore.
- **W4:** "New page" gives an empty page when its template is gone.
- **W5:** Everything around an unknown block is imported. The result names each doc that failed or came in only partly.
- **W6, W7, N6:** The palette opens the imported workspace. The AI switch and the dead shortcut are gone.
- **N1, N4:** Addresses, and text inside one paragraph, heading or list item, copy without backslashes and marks.
- **N2:** A selection keeps only the docs that are still listed. The Trash page had the same gap.
- **N3, C11:** One folder of a loop shows at the top level with the others inside, and canvases and folders can be moved out again.
- **N5:** "Move up" and "Move down" work for a selected block.

### Drive

- **D12:** A file added again goes up again, also when it was added offline.
- **D13:** A late delete spares a file that was added after it.
- **D14:** With a full Drive the app tries again after 30 seconds, then up to every 5 minutes, smallest file first.

## How the fixes were checked

- All 85 hunt tests of this list pass, without a changed assertion.
- The app's own suites: 2,221 tests pass. Three spec files fail as before: `realtime.spec.ts` (#565) and the mermaid and typst previews, which need a browser that is not installed here. Type check and lint report nothing.
- The hunt tests of 23 December: only the documented leftovers and the open low findings fail.
- Kotlin: the nine unit tests of the reminders pass.
- **In the running web app**, in a hidden Chrome with real storage:
  - F1: 5.5 MB of todos and two tabs. The edit survives leaving the second tab and a restart.
  - T12, T13: subtask and files with Ctrl+S, subtask after a lost tab, Escape. T20.
  - F6, F8: pause, rename and resume from the sidebar, also on another page and after a reload.
  - W1: the file in a table is not listed, a file without use is.
  - N1, N5: copying an address, and moving a selected block up and down.

## Limits of the fixes

- Google Drive, the phone and the native notifications were simulated. Nothing ran on a real phone, in the desktop window or against the real Google Drive (open task #493).
- **T8 to T17:** If Atlas was closed on the day before, opening it makes a carried "ring until done" todo ring again. On Android, Snooze on an old notification of a todo that was completed in the app rings once more.
- **T19:** In drafts saved by an older version, a removed subtask, tag or file comes back. A draft is not offered if another device edited the todo after the last typing.
- **F1:** If two tabs save within about 100 ms, the last one wins. **T7:** an old copy left by an older version is merged one last time.
- **F3:** Time up on one day, then more time on the next: all minutes count for the first day.
- **F5:** Complete on the Android notification does not start the next task.
- **W1:** Files of a deleted table column stay "in use", because AFFiNE leaves the cells in the doc.
- **W2:** Deletes stored by older versions are not sent: such a workspace comes back once. If a workspace was synced with two accounts, only the last one gets the delete.
- **W3:** Trash rows that were already doubled are not repaired.
- **W5:** A left-out AI chat is only logged, not named in the dialog.
- **N1:** An address with `|` next to formatted text still gets a backslash. **N4:** a whole heading or list item copied alone loses its mark.
- **N3:** A loop of empty canvas folders shows in Folders.
- **D13:** Needs this version on both devices. A duplicated note that uses the file leaves no trace on Drive, so a waiting delete still removes the file.

## Limits of the hunt

- Every test of the hunters was run a second time: 43 fail for the stated reason and 41 controls pass. The code behind every finding was read.
- W1: an extra test, `lead/w1-end-to-end.spec.ts`, runs the whole way with real local storage and the real sync code. After the deletion the file is gone on the device and on the simulated Drive. The click on the button itself was read.
- Only partly covered by a test, the rest was read: T10, F5, F7, F8, W4 and W5. The reports say which part.
- T10 and T14: the Kotlin half was only read.
- W5: the test uses a hand-written snapshot in AFFiNE's format, not a file exported by AFFiNE.
- The areas no hunter reached are at the end of each report. The largest: import and export with real files, journals on two devices, real sound, and everything on a real phone.
- Already known and not counted: #492, #496, #565, #566, T5, A2 and the low findings of 23 December.

## Repeat the tests

The tests are not in Git. They are in `.atlas-sync/resume/bug-hunt-2026-12-24/` on the development machine. They assert the correct behaviour, so **a failing test means the bug is there**. On the fixed code all of them pass. Use Node 22, because newer versions have no `localStorage` here:

```bash
for a in todos focus workspaces docs fixes lead; do PATH=~/.nvm/versions/node/v22.24.0/bin:$PATH .atlas-sync/resume/bug-hunt-2026-12-24/t.sh $a; done
```
