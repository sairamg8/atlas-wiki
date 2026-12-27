> **Checked on 24 December 2026.** All tests were run a second time and the code behind every finding was read. IDs in RESULTS.md: finding 1 is W1, 2 is D12, 3 is T19, 4 is D13, 5 is D14, 6 is C11. The names F1 to F6 in this report and its tests are its own and are not the F numbers of RESULTS.md.

# Fixes of 23 and 24 December: bug hunt, 24 December 2026

Checked at `bb2971a574`, range `135f9b6170..0fa9f28e19`. 6 findings: 1 high, 2 medium, 3 low. All are reproduced
with the project's real code. Tracked files are untouched.

Specs: `.atlas-sync/resume/bug-hunt-2026-12-24/fixes/`. They assert the correct behaviour, so a failing test is the
bug. Test names with F and a number fail, names with "control" pass. Finding 1 is F2, 2 is F1, 3 is F4, 4 is F3, 5 is
F5 and 6 is F6. Run:
`.atlas-sync/resume/bug-hunt-2026-12-24/t.sh fixes`. Google Drive is the project's own `FakeDrive`.

## 1. HIGH: Deleting "unused" files removes files that a table still uses, now from Drive too

- **Where:** `packages/frontend/core/src/modules/blob-management/entity/unused-blobs.ts:129` (`getUsedBlobs`) and
  `:80` (`deleteRemote`, new in `98e7708a71`).
- **Trigger:** In a note, add a table (database) with a column of type "Attachment" and put a PDF into a cell. Open
  Settings, workspace, Storage. The PDF is listed under unused files. Select all, Delete.
- **User sees:** The file in the table is gone on this device and on Drive. New devices never get it. Only a device
  that already had downloaded it keeps its copy, and that copy is not uploaded again.
- **Why now:** The wrong list is older than these fixes. Before `98e7708a71` the file stayed on Drive and came back
  when the workspace opened again (that was D3). The fix turned a harmless mistake into data loss.
- **Evidence:** REPRODUCED, `database-files.spec.ts`:
  `expected [ 'table-file', 'orphan' ] to not include 'table-file'`. Control: the file of an image block stays and the
  orphan goes. The scan reads only two block types:
  `if (flavour !== 'affine:image' && flavour !== 'affine:attachment') continue;`. The column writes its files with
  `blobSync.set` into the cells of an `affine:database` block (`database-block/properties/file/view.tsx:119, 262`).
  The test doc is written by hand in that shape. The Drive delete itself is a stub here; `remote-copy.spec.ts` of the
  project covers it.
- **Fix:** Also collect the file ids in the cells of `affine:database` blocks whose column type is `attachment`.
  Safer: count a file as used when its key appears anywhere in a doc.

## 2. MEDIUM: A file added again without a connection never reaches Drive if another device deleted it

- **Where:** `packages/common/nbstore/src/sync/blob/peer.ts:341` (`fullUpload`), new in `98e7708a71`.
- **Trigger:**
  1. A photo is on Drive and known to the laptop. No doc uses it any more.
  2. The laptop loses its connection. The user pastes the same photo into a note there. The upload fails.
  3. Within 15 seconds the upload loop runs. It finds the photo in its old list of Drive files and marks it as
     uploaded.
  4. The PC, which has not seen that note, deletes the photo as unused.
  5. The laptop is online again.
- **User sees:** The note arrives on the other devices with a missing image, for good. Restarting the laptop does not
  help: the mark says "uploaded". Only the laptop has the photo.
- **Evidence:** REPRODUCED, `blob-marks.spec.ts`, "F1": `expected 0 to be 1` copies on Drive after two restarts. The
  control is the same sequence without the loop pass while offline: the photo is uploaded.
- **Fix:** Set the mark from the list only for a file that has no failed or waiting upload of this session, or only
  right after a complete listing. Clearing the mark when the file disappears from a complete listing would also stop
  the deleted file from staying deleted, so prefer the first way.

## 3. MEDIUM: After a restart, a recovered todo draft still drops subtasks that synced in

- **Where:** `packages/frontend/tessera-module/src/components/useZenDraftReset.ts:132`, together with
  `hooks/zenDraftNormalize.ts` (`mergeById3Way`, from `a897911c4c`).
- **Trigger:**
  1. On the phone add a subtask to a todo. The PC has not synced yet.
  2. On the PC open the todo, add another subtask and do not save. The app is closed or crashes.
  3. Start the PC again. Sync brings the subtask from the phone. Open the todo: the unsaved draft is back. Save.
- **User sees:** The subtask from the phone is gone, on all devices. Tags and files are merged the same way.
- **Evidence:** REPRODUCED for subtasks, `draft-journal.spec.ts`, with the real editor hook and save action:
  `expected [ 'one', 'pc' ] to deeply equal [ 'one', 'pc', 'phone' ]`. Control: without the restart the same save
  keeps all three. So T6 is cured only while the app stays open.
- **Cause:** The saved draft does not contain the version it started from. On reopening, the newest stored todo
  becomes the base (`baseItemRef.current = structuredClone(item)`). An entry that is in the base but not in the draft
  then looks deleted by the user.
- **Condition:** The last typing must be newer than the edit from the phone (`journal.updatedAt > item.updatedAt`).
  Otherwise the draft is not offered.
- **Fix:** Save the base with the draft in the journal and use it as `baseItemRef` when the draft is recovered. For
  an old journal entry without a base, merge the lists as a union.

## 4. LOW: A delete that waited for the connection removes a file that is in use again

- **Where:** `packages/common/nbstore/src/sync/blob/peer.ts:409` (`fullDownload`), new in `98e7708a71`.
- **Trigger:** Delete an unused photo in Settings while Drive does not answer. Before this device connects again, put
  the same photo into a note on another device. That device finds the photo on Drive and does not upload it. Then
  start the first device.
- **User sees:** The first device deletes the photo on Drive without checking whether a note uses it now. The image is
  missing everywhere except on the device that added it, which believes it is uploaded.
- **Evidence:** REPRODUCED, `blob-marks.spec.ts`, "F3": `expected 0 to be 1`. Control: nobody uses the file, and it is
  deleted later as intended. Low, because it needs the same file and a failed delete.
- **Fix:** Store the ids of the Drive files with the waiting delete, and have `set()` upload a new copy, or refresh the
  file's date, when it finds an existing one. Then delete only the old ids that did not change.

## 5. LOW: After a full Drive, attachments do not go on by themselves

- **Where:** `packages/common/nbstore/src/sync/blob/peer.ts:325`.
- **Trigger:** Add a photo while Google Drive is full. Make room on Drive and wait.
- **User sees:** "Storage full" stays and the photo is not uploaded until the app restarts or another attachment is
  added. Notes do go on by themselves since `d095a1a3a3`, so the two halves of sync now behave differently.
- **Evidence:** REPRODUCED, `blob-marks.spec.ts`, "F5": `expected 0 to be 1`. Control: uploaded after a restart. This
  is older than the fixes (it comes from AFFiNE). D6 cured only the notes.
- **Fix:** Let the loop try one file again every few minutes while `overCapacity` is set.

## 6. LOW: In canvas folders that were moved into each other, a canvas cannot be moved between them

- **Where:** `packages/frontend/core/src/modules/canvas/services/canvas.ts:129` (`moveCanvas`), with
  `canvas/tree.ts:88-111` from `ef884f523f`.
- **Trigger:** Two devices move the folders Home and Work into each other. Home now shows at the top with Work inside.
  Drag a canvas from Home to Work.
- **User sees:** The canvas stays in Home. A second, hidden link is created with every try.
- **Evidence:** REPRODUCED, `canvas-cycle.spec.ts`, "F6": `expected 'home' to be 'work'`. Controls: the same move works
  in normal folders, and moving the canvas out to another folder works.
- **Cause:** `moveCanvas` looks only for links below the canvas root
  (`.filter(row => this.folderStore.isAncestor(row.id, CANVAS_ROOT_ID))`). A folder in a cycle is not below it, so the
  old link is not found and not removed.
- **Way around:** Move one of the two folders to the top level first.
- **Fix:** Take the link that the tree shows (`findCanvas(...).item.nodeId`) as the one to move.

## Checked and found sound

"Read" means traced in the code, without a new test.

- **Large uploads (`d9559ed043`), read:** lost chunk, lost answer, expired session, 401 in the middle, abort, two
  uploads of one file, full Drive. The desktop header fix covers `PUT`.
- **Todos attachments (`f6441a0013`), read:** the wait list is cleared after success and by "Sync now".
- **One failing note (`d095a1a3a3`), read:** retry timers are cleared on stop, and a failed push does not move the
  pushed clock forward.
- **Listing limit (`b09c2456be`) and new sign-in (`5ebfd71648`), read:** `GoogleOAuthError` carries `code`, on
  desktop and Android.
- **Marks per account (`98e7708a71`), read:** switching accounts back and forth. The existing specs cover it.
- **Carry-forward (`c94d853060`) with repeating todos (`62b988f45e`), read:** completed on one device and carried on
  the other, completed on both, weekly and monthly. One known leftover is finding 10 in `reports/todos.md`.
- **Sidebar pause (`fd00b2c81d`), read:** no loop between the sidebar and Todos.
- **Desktop, read:** settings writes, shared updater with one refused prompt, stall limit of the download, missed
  reminders and the clock check.
- **Android, read (Kotlin, not run):** focus buttons from the background, hidden bridge, Back with an open dropdown,
  and the time zone move of alerts, also for "ring until done" (`atMs`, `nextMs` and `untilMs` move together).
- **Trash (`dd6da4fef4`, `673928b182`), read:** a row without its folder deletes only itself. A doc that left its
  folder is listed again and is not deleted with it.
- **Canvas template (`28c6decc6d`), read:** a page template used on a canvas leaves it a canvas.
- **Copy (`eda4aa8004`), read:** formatted text, nested blocks and several blocks with code still copy as Markdown.
- **Ctrl+A (`165a148a60`), read:** the active side changes with the first press in it.
- **Release (`42c7a68529`), read:** install, templates and native module come before the build. A failure stops it. The
  native build uses the release profile and its `.node` file is ignored by Git, so the clean-tree check still passes.

## Not reached

- Nothing ran on a phone, in a real desktop window or against the real Google Drive.
- Whether Google lets the app read the `Location` and `Range` headers of an upload from its own window. The fake Drive
  cannot show it. If not, large uploads would fail or restart. Worth one real upload over 5 MB (open task #493).
- A snoozed alert (10 minutes) that crosses a time zone change on Android moves by the zone difference. Seen in the
  code (`TaskReminders.restore`), not followed further.
- `tools/atlas/verify-release.sh` was not run, because this hunt allows only `t.sh`.
