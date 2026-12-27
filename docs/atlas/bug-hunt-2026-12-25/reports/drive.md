# Drive sync, accounts, workspaces, storage and backup

> **All findings here are fixed** (25 December 2026). IDs in [RESULTS.md](../RESULTS.md): findings 1 to 11 are G1 to G11.

Hunter report, 25 December 2026, `atlas` at afa6e09952. Scripts: `../drive/`, run with Node 22 as
`node --no-warnings --import ./reg.mjs <script>.mjs` (the loader transpiles the real sources in memory; Drive is the
fake Drive of the test folder).

## Findings

### 1 · medium · LOGIC · The Drive folder is trashed by hand: Atlas makes a new empty one, does not upload the notes again and says "Up to date"

- **Where:** `packages/common/nbstore/src/sync/doc/peer.ts:1251` (`resolveMetadataPeer` runs only when the loop starts),
  `packages/common/nbstore/src/impls/gdrive/space.ts:168-178` (a full poll replaces `folders` while connected).
- **Trigger:** Atlas is open and synced. In Google Drive, move "Tessera Atlas Sync" (or the folder of a workspace) to
  the trash, rename it or delete it. Keep Atlas running.
- **User sees:** "Up to date", with an empty new folder on Drive. Only notes edited after that are uploaded. A new
  phone gets the workspace without its page list and without the other notes. If the computer is lost before Atlas is
  restarted, nothing on Drive can bring the notes back. Attachments do not have this problem: their marks follow the
  folder on every round (`sync/blob/peer.ts`, `metadataPeer`).
- **Evidence:** REPRODUCED, `drive/trash-folder.mjs`. After the trash and two full polls: state `synced: true`, error
  null, docs on Drive: none. After one edit: only `n1`. New phone: `synced: true`, root and `n2` empty. Only a restart
  of the first device uploads all three.
- **Fix:** when `folders.workspace` changes during a refresh, end the running doc sync loop (for example reconnect the
  connection), so that `resolveMetadataPeer` and `connectIndexedDocs` run against the new folder.

### 2 · medium · LOGIC · A phone deletes its unsynced offline edits for good when the workspace was deleted on another device

- **Where:** `packages/frontend/core/src/components/gdrive-auto-sync/pull-workspaces.ts:150-179`,
  `packages/frontend/core/src/modules/workspace-engine/impls/local.ts:301-315`,
  `packages/frontend/apps/android/src/app.tsx:59`.
- **Trigger:** Edit notes on the phone without a network. On the computer, delete that workspace. The phone comes online.
- **User sees:** The workspace disappears, the app jumps to another workspace, no message. The offline edits are gone.
- **Evidence:** READ. The loop over `states.deletedIds` never asks whether the local copy has unsent changes. On
  Electron the copy goes to the archive (`moveToTrash`) and can be enabled again in Settings. On Android
  `nativeLocalWorkspaceDelete` calls `NbStore.deleteSpace`, which has no archive. The person who deleted the workspace
  was warned about "local and cloud data", but not that another device had newer work.
- **Fix:** on Android, before a remote deletion, check for documents that were not pushed. If there are some, keep the
  copy under a new workspace id or ask first. In every case show "<name> was deleted on another device".

### 3 · medium · LOGIC · The workspace switcher cannot be used with the keyboard

- **Where:** `packages/frontend/core/src/components/workspace-selector/workspace-card/index.tsx:434-446` (role `button`,
  `tabIndex` 0, only a click handler), used in `user-with-workspace-list/workspace-list/index.tsx:110-121`.
- **Trigger:** Open the switcher with Enter, move to another workspace, press Enter or Space.
- **User sees:** Nothing happens. The arrow keys never reach the workspaces, they stay on "Create workspace".
- **Evidence:** REPRODUCED, `drive/ui3.mjs`: ArrowDown four times gives `new-workspace` each time; Enter on the focused
  card "First" leaves the address unchanged; a click on the same card switches. Old AFFiNE code, but it blocks a main
  action for keyboard users.
- **Fix:** render each entry of the list as a `MenuItem`, or handle Enter and Space on the card.

### 4 · low · LOGIC · Archived workspaces: the list is empty after the last item of page 2 is deleted

- **Where:** `packages/frontend/core/src/desktop/dialogs/setting/general-setting/backup/index.tsx:206-241`.
- **Trigger:** Desktop, 7 archived workspaces. Go to page 2 and delete the only one there.
- **User sees:** An empty box and no page buttons, although 6 archived workspaces exist. Closing and opening Settings
  helps. With 13 items and page 3 the box is empty too, but the page buttons stay.
- **Evidence:** READ. `pageNum` stays 1, `slice(6, 12)` of 6 items is empty, the page buttons need more than 6 items
  (line 230) and `isEmpty` is false. The panel for unused files has this correction (`blob-management.tsx:306-315`).
  Old AFFiNE code.
- **Fix:** use `Math.min(pageNum, lastPage)` when slicing.

### 5 · low · LOGIC · Archived workspaces: a failed "Enable local workspace" spins for ever and shows no error

- **Where:** `packages/frontend/core/src/desktop/dialogs/setting/general-setting/backup/index.tsx:82-106`.
- **Trigger:** Enable an archived workspace while the disk is full or its file is damaged.
- **User sees:** The three dots become a spinner that never ends and the menu cannot be opened again. If the call gives
  back no id, the spinner stops, also without a message.
- **Evidence:** READ. `recoverBackupWorkspace` (copying a database in the helper process) is awaited without `try`;
  `setImporting(false)` stands only behind it. Old AFFiNE code.
- **Fix:** `try/catch/finally` with `notify.error` and the real error text.

### 6 · low · CSS · Archived workspaces: date and menu button are cut off when the window is 800 px wide or less

- **Where:** `packages/frontend/core/src/desktop/dialogs/setting/general-setting/backup/styles.css.ts:32-62`.
- **Trigger:** Desktop window of 641 to 800 px, or a large window with 160-200 % zoom, and an archived workspace whose
  name has about 25 letters or more. With a very long name the button is cut by 7 px at every width.
- **User sees:** "Deleted on Dec 25, 2026 at 1", the rest and the three dots are outside the box. A click on the row
  still opens the menu.
- **Evidence:** REPRODUCED as a simulation, `drive/ui5.mjs` (rows with the exact values of the file, put into the real
  dialog, because the panel exists only on desktop). The dots end beyond the right edge by 55 px at 800, 79 at 768, 130
  at 700 and 174 at 641 for "Household and garden plans 2026". Picture: `drive/shots/backup-768.png`.
- **Fix:** `minWidth: 0` on `listItemLeftLabel` and `flex: 'none'` on `listItemRightLabel`.

### 7 · low · LOGIC · Enter does nothing in the "Name your workspace" dialog

- **Where:** `packages/frontend/core/src/desktop/dialogs/create-workspace/index.tsx:59-67`.
- **Trigger:** Switcher, Create workspace, type a name, press Enter. On a phone: the Done key of the keyboard.
- **User sees:** Nothing. The same field on the start page creates the workspace with Enter.
- **Evidence:** REPRODUCED, `drive/ui3.mjs` (dialog stays, address unchanged) and `drive/ui6.mjs` (start page works).
  The error message of this dialog is also only "please try again later." (lines 97-100), without the real cause.
- **Fix:** `onEnter` on the input that runs the same function as the Create button; put the error text in the message.

### 8 · low · LOGIC · Large transfers in a workspace that is not open are stopped after 3 minutes

- **Where:** `packages/frontend/core/src/components/gdrive-auto-sync/prefetch.ts:123` and `168-183`.
- **Trigger:** Two workspaces. The one that is not open has a first sync or a file that needs more than three minutes.
- **User sees:** "Sync failed" in the header and "Sync timed out. Local changes are saved." although the transfer was
  still progressing. The next try is only at "Sync everything", a restart or a network change.
- **Evidence:** READ. One fixed `AbortSignal.timeout(180_000)` for all documents and files of a workspace; afterwards
  the workspace is released. Not measured with a slow line.
- **Fix:** restart the limit whenever `state$` shows progress.

### 9 · low · LOGIC · A full Drive or a refused request shows raw JSON from Google

- **Where:** `packages/common/nbstore/src/impls/gdrive/drive-request.ts:58-65`, shown by
  `packages/frontend/core/src/desktop/dialogs/setting/workspace-setting/storage/gdrive-sync.tsx:180-202`.
- **Trigger:** Google Drive is full and a note is edited.
- **User sees:** `Google Drive request failed (403 Forbidden): { "error": { "errors": [ { "domain": …` of up to 500
  letters in Sync activity, and again in "Recent failures". Attachments show "Storage full" for the same cause; Todos
  show only "Drive upload failed (403)".
- **Evidence:** READ.
- **Fix:** take `error.message` out of the JSON ("The user's Drive storage quota has been exceeded.") and use the
  same text in all three places.

### 10 · low · LOGIC · After a double Drive folder was merged, two devices can keep separate todo files until a restart

- **Where:** `packages/frontend/tessera-module/src/services/driveSync.ts:90-166`,
  `packages/frontend/tessera-module/src/hooks/driveSyncPass.ts:158`, `packages/common/nbstore/src/impls/gdrive/folders.ts:58`.
- **Trigger:** Two new devices make the Drive folder at the same moment, both write todos, then the folders are merged.
- **User sees:** Todos of one device do not appear on the other, both say "Synced". A restart repairs it.
- **Evidence:** READ. The merge moves the second `atlas_action_v1.json` next to the first. A device that knows a file id
  goes on with it, and looks for the right file only in its first pass (`verifyLocation`).
- **Fix:** look for the file again every few minutes, or when the parent folder of the known file has changed.

### 11 · low · CSS · A long Arabic workspace name loses its beginning instead of its end

- **Where:** `packages/frontend/core/src/components/workspace-selector/workspace-card/index.tsx:463` (and the name in
  `WorkspaceSyncInfo`, same file).
- **Trigger:** A workspace with a long Arabic, Hebrew or Urdu name; open the switcher.
- **User sees:** The dots stand on the right, where the name begins, so the first word cannot be read.
- **Evidence:** REPRODUCED, `drive/ui7.mjs`, picture `drive/shots/switch-names-1280.png`, third row.
- **Fix:** `dir="auto"` on the element with the name.

## Folder name

The name is an identifier, not a label. Every lookup is `name = 'Tessera Atlas Sync'` in the top folder of the Drive.

| Place                                                                                                      | Does                                                                            |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `packages/common/nbstore/src/impls/gdrive/api.ts:53`                                                       | constant `GDRIVE_ROOT_FOLDER_NAME` for notes and files                          |
| `…/gdrive/space-listing.ts:30`                                                                             | finds or creates it for each workspace that syncs                               |
| `…/gdrive/workspaces.ts:41` (`findRoots`)                                                                  | finds it: workspace list, names, deletion marks                                 |
| `…/gdrive/workspaces.ts:130` and `:199`                                                                    | finds or creates it: set a workspace name, delete a workspace                   |
| `…/gdrive/folders.ts:44-130`                                                                               | the shared find, create and merge code (merges only folders with the SAME name) |
| `packages/frontend/atlas-shared/src/drive.ts:13`, `:46-117`                                                | a SECOND constant, `ATLAS_DRIVE_FOLDER_NAME`, finds or creates it for Todos     |
| `packages/frontend/atlas-shared/src/sync/folderCache.ts`, `tessera-module/src/services/driveSyncLocate.ts` | use the second constant                                                         |
| `…/setting/workspace-setting/storage/gdrive-sync.tsx:131`                                                  | text on the screen only                                                         |
| `atlas-shared/tests/atlasSharedDrive.test.ts:109`, `nbstore/…/__tests__/gdrive.spec.ts:24`                 | tests with the literal name                                                     |

**New version uses "Atlas Wiki Sync", an old version still runs** (REPRODUCED, `drive/folder-name.mjs`):

1. The new version does not find the old folder and creates an empty second one. It uploads everything again.
2. From then on the devices no longer see each other. An edit on each side stays on its side. Both show "synced",
   without an error. The same happens to todos, new workspaces and names.
3. A workspace deleted on the old version is still active for the new one (`active: [ws1]`), because the deletion mark is
   in the old folder. It can come back.
4. A new device with the new version sees only what an updated device uploaded again. If no updated device had the
   notes, it finds nothing.
5. Changing only one of the two constants separates notes and todos into two folders.

**New version renames the existing folder instead** (REPRODUCED, same script): the old version does not find it, creates
a new empty "Tessera Atlas Sync" and goes on there. A new device with the old version gets an empty workspace that says
"synced". A running old device is in the state of finding 1.

**Going back to an older version** is the same split in the other direction: what was written under the new name is not seen.

**Safe way:** keep `Tessera Atlas Sync` as the name on Drive and change only the text on the screen. If the folder must
get the new name: first release a version that finds BOTH names (or a mark in `appProperties`) and still writes to the
old one. Rename only in a later release, when no older version is in use, with one shared constant for notes and todos.
Keep the same Google OAuth client too: with the `drive.file` permission a new client sees none of the old files.

## Checked and found sound

- Compaction (snapshot before deletion, 10 minutes of grace, one snapshot per device), missing parts of the history.
- 401 (one refresh, then signed out), revoked sign-in, 429 and 403 rate limits, a full Drive keeps the changes locally.
- Accounts: workspaces of another account are hidden and not uploaded; waiting deletions are kept per account.
- A deletion mark wins over an old listing; restore and import of a file make a new workspace id.
- Two root folders with the same name are merged, file ids stay. Files of 0 bytes; parts for files over 5 MB.
- The search for unused files waits for a complete sync and stops when a document is incomplete.
- Todos file in the trash or moved: found again and merged without losing entries.
- Double click on Create makes one workspace; a name of only spaces becomes `my-space`.
- Layout measured without a problem: start page and its name field at 1280x800, 1024x768, 768x1024, 640x480, 844x390,
  390x844 and 390x400 (64 Telugu letters, one long word); switcher with 21 workspaces at 1280x800 and 844x390 (it
  scrolls, "Create workspace" stays visible) and with long Telugu and Latin names at 1280; create dialog at 640x480 in dark; storage settings at 1280, 768 and 390.
- The one repeated note of `layoutProblems` ("past right edge 10", split view root) shows nothing on the screen.

## Not reached

- A real Google account, real quota and rate limits, the Android app and the desktop app themselves.
- Switcher at 390 px: the script could not open the closed sidebar, so it was not measured (the menu is 300 px wide).
- Sync activity with long errors and the sign-in code row: read, not drawn. Dark theme only on start page and create dialog.
- Android with a full localStorage: `gdrive-config.ts:67` writes without a guard; I did not follow every caller.

## Old names seen

- `packages/frontend/core/src/desktop/pages/index/start-page.tsx:82` "Welcome to Tessera Atlas", `:86` "Already use
  Tessera Atlas on another device?", `:81` the Tessera logo.
- `packages/frontend/core/src/desktop/dialogs/setting/workspace-setting/storage/gdrive-sync.tsx:131` "'Tessera Atlas Sync' folder".
- `packages/frontend/core/src/desktop/dialogs/setting/general-setting/backup/import-workspace.tsx:31` ".affine" and
  "exported from Tessera Atlas or AFFiNE" (AFFiNE is right here: it names the source of the file).
- `packages/frontend/apps/electron/src/helper/dialog/dialog.ts:220` "Load Workspace from a AFFiNE file".
- `packages/frontend/tessera-module/src/services/webNotifications.ts:14` page title "Tessera Atlas".
- `packages/frontend/tessera-module/src/hooks/useFocusPlatform.ts:213` and `:215` tray text "Tessera Atlas — …".
- `packages/frontend/tessera-module/src/hooks/useNativeFlushBridge.ts:88` file `tessera-atlas-action-autobackup.json`.
- `packages/frontend/tessera-module/src/components/SyncOverlays.tsx:118` `~/.config/tessera-atlas/google_oauth.json`.
- `packages/frontend/i18n/src/resources/en.json:812`, `:813`, `:1978` and the same keys in the other languages
  ("Tessera Atlas Sync" as the name of the cloud); I found no screen of this area that still uses these three.
- Only for cloud workspaces, which Atlas cannot create: `workspace-card/index.tsx:50` and `:101`, `pages/index/index.tsx:80`.
- The folder on Google Drive itself: see "Folder name".
