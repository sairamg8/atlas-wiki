> **Checked on 24 December 2026.** All tests were run a second time and the code behind every finding was read. IDs in RESULTS.md: findings 1 to 7 are W1 to W7.

# Workspaces, account, settings, backup and Trash: hunt of 2026-12-24

Paths starting with `core/` mean `packages/frontend/core/src/`.
Specs are in `.atlas-sync/resume/bug-hunt-2026-12-24/workspaces/`. Run them with `t.sh workspaces [name filter]`.
A test named BUG asserts the correct behaviour and fails today. Each spec has a CONTROL test that passes.

## Findings

### 1. HIGH: Files in a database "Attachment" column are listed as unused, and deleting them destroys them

- **Where:** `core/modules/blob-management/entity/unused-blobs.ts:129`; the deletion on Drive is at line 80.
- **Trigger:** Add an Attachment column to a database and put a file in a cell. Open Settings > Storage, select all unused attachments and delete them.
- **User sees:** The file in use is in the list, shown only by its id, type and size. After the deletion the cell still shows the file name, but the file is gone. With Drive sync on, it is also deleted on Drive.
- **Evidence:** REPRODUCED for the listing, `unused-blobs-database.spec.ts`: `expected [ 'in-cell', 'nowhere' ] to not include 'in-cell'`. The control shows that a file in an attachment block is not listed. The cell value was built with the app's own column definition and database model, not by clicking through the upload. The deletion itself is READ:
  `if (flavour !== 'affine:image' && flavour !== 'affine:attachment') { continue; }` skips database blocks, and `await workspace.engine.blob.deleteRemote(blob);` removes the Drive copy.
  The delete button checks the list again first, but with the same function.
- **Fix:** Also collect the file ids in `prop:cells` of `affine:database` blocks, for columns of type `attachment`.

### 2. MEDIUM: A workspace deleted while signed out of Google comes back after signing in

- **Where:** `core/modules/workspace-engine/impls/gdrive-config.ts:164` (`addPendingDeletedWorkspace`) and `core/components/gdrive-auto-sync/pull-workspaces.ts:69`.
- **Trigger:** A workspace is on Drive. Sign out, or let Google end the sign-in. Delete the workspace, then sign in to the same account.
- **User sees:** The deleted workspace is back in the list and downloads again. Other devices never remove it. No content is lost. Deleting it again while signed in works.
- **Evidence:** REPRODUCED, `signed-out-delete.spec.tsx`, with the real provider, config and pull code against the fake Drive: `expected [ 'ws-keep', 'ws-old' ] to deeply equal [ 'ws-keep' ]`. The control deletes while signed in and the workspace stays away.
  Cause: without an email the deletion is stored under `__default__`, and the pull reads only the entry of the signed-in email.
- **Related:** RESULTS.md lists the same limit for attachments (D3). It does not mention workspaces. Pending doc deletions use the same key (`addPendingDeletedDoc`); their effect was not tested.
- **Fix:** Remember which account a workspace synced with and store the deletion under that account. Do not send `__default__` entries to whichever account signs in next without that check.

### 3. MEDIUM: A favourite folder in Trash stays in Favourites, and deleting it there again breaks Restore

- **Where:** `core/desktop/components/navigation-panel/nodes/folder/index.tsx:73`, `core/modules/organize/stores/folder.ts` (`trashFolder`).
- **Trigger:** Mark a folder as favourite and delete it. It is still under Favourites, so delete it there again.
- **User sees:** After the first delete the folder looks alive in Favourites. The second delete asks nothing. Trash then has two rows: "Untitled folder" and the folder. Restoring the folder does not bring back its docs, which stay in Trash one by one. By reading, a subfolder also returns to the top level instead of its old place.
- **Evidence:** REPRODUCED, `favourite-trashed-folder.spec.tsx`, with the real folder node, delete hook and store. First test: `expected <span data-testid="name"> to be null` (it shows "Work"). Second test: received `{ trashRows: 2, restoredDocs: [] }`, expected `{ trashRows: 1, restoredDocs: ['plan'] }`. The controls show that a live folder is displayed and that a folder deleted for good disappears.
- **Fix:** Do not render a folder that is inside a `trashed-folder` record, and let `trashFolder` do nothing for a folder that is already in Trash.

### 4. MEDIUM: "New page" in the sidebar opens nothing once the page template is deleted for good

- **Where:** `core/modules/doc/services/docs.ts:325-335`, called from `core/modules/app-sidebar/views/add-page-button/index.tsx:51`.
- **Trigger:** Set a page template in the workspace settings, delete that doc, then delete it from Trash. Click the new page button in the sidebar.
- **User sees:** No page opens and there is no message. Every click leaves one more empty doc in All docs. The template setting shows "Keep empty" because it cannot find the title, so nothing points to the cause. Way around: choose another template or switch the setting off.
- **Evidence:** REPRODUCED at the service, `deleted-template.spec.ts`: the call fails with `Doc record not found`, and one empty doc is left behind. The control shows that a template that is only in Trash still gives a page. That the button then opens nothing is READ: `openDoc` comes after the failing `await`.
- **Note:** This code comes from AFFiNE unchanged. It is reported because it blocks a main action.
- **Fix:** In `duplicateFromTemplate`, treat a missing template like one in Trash and return the empty page.

### 5. MEDIUM: Importing an AFFiNE snapshot with an AI chat block drops canvas content and reports success

- **Where:** `blocksuite/framework/store/src/transformer/transformer.ts:549` and `:612`; the block type was removed in `core/modules/workspace/global-schema.ts` (commit `2042fc226d`); `core/desktop/dialogs/import/index.tsx:401` hides the failure.
- **Trigger:** Export a doc as a snapshot from AFFiNE where an AI chat was saved to the canvas and other canvas blocks follow it. Import the zip here.
- **User sees:** "Import completed". The page text is there, but the blocks that follow the chat on the canvas (frames, images, edgeless text) are missing. The original zip is not changed.
- **Evidence:** REPRODUCED, `snapshot-ai-block.spec.ts`: received `{ frames: 0, returned: 0 }`, expected `{ frames: 1, returned: 1 }`, after `TypeError: Cannot destructure property 'draft' of 'node' as it is undefined`. The control imports the same doc without the chat completely. The success message is READ: failed docs are removed with `.filter(doc => doc !== undefined)` and the dialog always sets `success`.
- **Limits:** Nothing is lost if the chat is the last block on the canvas. The snapshot in the test is hand-written in AFFiNE's format, not a file exported by AFFiNE.
- **Fix:** Skip empty places in `children` when the block tree is built, and report docs that could not be imported.

### 6. LOW: "Import workspace" in the command palette gives no sign that it worked

- **Where:** `core/commands/affine-creation.tsx:98`.
- **Trigger:** Desktop app, command palette, "Import workspace", choose a valid `.affine` file.
- **User sees:** Nothing. The workspace is added to the list, but it does not open and there is no message, so a user may import it twice.
- **Evidence:** READ. The command calls `globalDialogService.open('import-workspace', undefined);` without a callback, and the dialog shows a message only for errors. The same action in Settings opens the workspace: `if (payload) openPage(payload.workspace.id, 'all');`.
- **Fix:** Open the imported workspace from the command too.

### 7. LOW: Experimental features still has an AI switch that does nothing

- **Where:** `core/modules/feature-flag/constant.ts:227`.
- **Trigger:** Open Settings > Experimental features.
- **User sees:** "Send detailed object information to AI", switched on, in an app without AI.
- **Evidence:** READ. `enable_send_detailed_object_to_ai` has `configurable: true`, and a search of core, the apps and `blocksuite/affine` finds no other use of the name.
- **Fix:** Remove the flag, like the other AI flags.

## Checked and found sound (by reading, unless stated)

- First start, first workspace, missing last-opened workspace, and leaving a workspace that is gone.
- Deleting a workspace while signed in: it is sent to Drive and does not come back (also a passing control test).
- Importing a `.affine` file: it gets a new id, so an old Drive deletion does not remove it, and importing twice gives two separate workspaces.
- Sign-in and sign-out with several tabs open: the store is shared, so one change reaches all tabs.
- A stale local workspace name does not overwrite a newer name on Drive at start.
- Trash for folders outside Favourites: delete, restore, subfolders whose parent is in Trash, docs in several trashed folders.
- Settings lists: no cloud, billing or member tabs are left. The notification button is hidden without a session.
- Appearance, tray, editor (general) and About panels: no dead switch found.

## Not reached

- Running the real apps: everything here comes from specs and reading.
- Opening (not importing as a snapshot) an old doc that contains an AI chat block, for example from an imported `.affine` file.
- Workspace deletion and file import on the Android side.
- A `.affine` export or full backup while other tabs write to the same workspace.
- Settings: Todos panel, workspace properties, and the canvas defaults in the editor settings.
- Collections that point to deleted docs; version history, comments and audio transcription leftovers.
- `/template/import` and `/clipper/import`: both still expect an AFFiNE sign-in, but no way to reach them inside the app was found, so they are not reported.
- A workspace renamed while the app was offline may keep its old name on the Drive folder (`workspace-metadata.tsx`). Not proven.
