> **Checked on 23 December 2026.** All 14 tests were run a second time. **The two-device tests here have a fault:** both devices create their own page list, so merging them loses the canvas at random, even without the bug. Use `canvas-check/two-devices.spec.tsx` for findings 1, 2, 5 and 6. It has controls and confirms all four in 5 of 5 rounds. IDs in RESULTS.md: C1 to C10.
>
> **Fixed since:** findings 1 and 2 in `dd6da4fef4`, finding 3 in `28c6decc6d`, 4 in `eda4aa8004`, 5 in `ef884f523f`, 6 in `673928b182`, 7 in `165a148a60`.

10 findings in canvases, folders, trash and navigation: 8 reproduced with specs, 2 traced only. Two can permanently delete content the user still wants (1 and 2). Nothing was fixed and no tracked file changed.

Repo: `<repo>`
Specs: `<repo>/.atlas-sync/resume/bug-hunt-2026-12-23/canvas/`
Run one: `.atlas-sync/resume/bug-hunt-2026-12-23/canvas/run.sh trash-ui.spec.tsx`

Each spec asserts the correct behaviour, so **a failing spec means the bug is present**. `setup.ts` builds one "device" from the real doc, canvas and folder services over in-memory Yjs. "Two devices" means two of these exchanging Yjs updates, not Google Drive. Nothing was checked in the running app.

`CORE` = `<repo>/packages/frontend/core/src`
`BS` = `<repo>/blocksuite/affine`

## High

**1. Two devices trash the same folder; deleting the leftover Trash row destroys the real folder's canvases or docs.**

- Where: `CORE/desktop/pages/workspace/trashed-folders.tsx:89`. `folder.folder?.docIdsInside() ?? folder.docIds` falls back to the recorded ids when the row has no folder. Cause: each device creates its own wrapper row in `trashFolder` (`CORE/modules/organize/stores/folder.ts:219`), but the folder can only sit under one.
- Steps: folder "Work" with one canvas on A and B. Both trash it before syncing, then sync. Trash shows "Work · 1 canvases" and "Untitled folder · 1 canvases"; the second opens to "Folder data is missing." Delete the second permanently, then restore "Work".
- User sees: "Work" comes back, but its canvas is gone for good.
- REPRODUCED, `trash-ui.spec.tsx` (real Trash component; confirm dialog and navigation mocked): `TWO-DEVICE canvas still exists after restoring Work: false`. `sync.spec.ts` shows the two rows.
- Fix: when `folder.folder` is missing, remove only the wrapper and never delete docs. Better, also hide such a row if its docs are inside another trashed folder.

**2. A doc linked in two trashed folders is destroyed when either one is deleted permanently.**

- Where: same handler, `trashed-folders.tsx:89-95`. It deletes every trashed doc inside, without checking other trashed folders.
- Steps: doc D is in docs folders Alpha and Beta. Delete Alpha, then Beta. Trash shows "Alpha 1 doc" and "Beta 0 docs". Delete Beta permanently, then restore Alpha.
- User sees: a row labelled "0 docs" deleted a doc, and Alpha returns without it. The dialog does say docs inside will be deleted, but the label says there are none.
- REPRODUCED, `trash-ui.spec.tsx`: `SHARED rows: [ 'Beta0 docs', 'Alpha1 doc' ]`, `SHARED doc still exists after restoring Alpha: false`.
- Fix: skip docs that another trashed folder also holds, and count the label from the same list the delete uses.

**3. Using a canvas as a template turns ordinary pages and journals into canvases.**

- Where: `CORE/modules/doc/services/docs.ts:395`. `duplicateFromTemplate` copies every property except `id`, `isTemplate` and `journal`, so `isCanvas: true` is copied too.
- Steps: tick Template in a canvas's Info panel. Then use it from an empty page's starter bar, as the page template for New doc, or as the journal template.
- User sees: the page is forced into edgeless, leaves All docs and appears at the top level of Canvases. As page template, this hits every new doc. I found no UI that sets `isCanvas` back to false.
- REPRODUCED at service level, `template.spec.ts`: `page isCanvas true mode edgeless new isCanvas true`. The three UI entry points were traced to this function, not clicked.
- Fix: add `'isCanvas'` to `removedProperties` at line 395 only. The `duplicate` method (line 309) can stay as it is.

## Medium

**4. Copy as Markdown corrupts plain text and code pasted elsewhere.**

- Where: `BS/foundation/src/clipboard.ts:31` (`MarkdownCopyTextAdapter.fromSliceSnapshot`). It also covers code blocks: they have their own config for paste only, although the commit message of `15169a79c3` says they keep their own.
- User sees: `my_file_name.ts` copies as `my\_file\_name.ts`. `https://x.y/?a=1&b_c=2` copies as `https://x.y/?a=1\&b\_c=2`, which breaks the link. Text selected inside a code block copies with fences.
- REPRODUCED at adapter level, `copy.spec.ts`: `part of a code block {"now":"```bash\nnpm run build\n```\n","before":"npm run build"}` (`before` is AFFiNE's adapter).
- TRACED: pasting that into another Atlas code block inserts the fences or backslashes literally, because `BS/blocks/code/src/clipboard/index.ts:104-123` inserts raw `text/plain`. The code block's Copy button uses the same route.
- Fix: if the slice is one code block or one unformatted paragraph, use the inherited plain-text output. The code comment lists "code fences" as intended, so fences for a mixed selection look deliberate.

**5. Two devices moving two canvas folders into each other makes both folders vanish.**

- Where: `CORE/modules/canvas/tree.ts:84`. The walk starts at the canvas root and never reaches a cycle.
- Steps: A moves "Work" into "Home", B moves "Home" into "Work", then sync.
- User sees: both folders and any subfolders disappear on both devices, with no way back in the UI. The canvases survive at the top level.
- REPRODUCED, `sync.spec.ts`: `CYCLE a: in-work | b: in-work`, while the rows remain as `['Work','Home'], ['Home','Work']`.
- Fix: in `buildCanvasTree`, show one folder of each unreachable cycle at the top level. Rows under `TRASH_PARENT_ID` must stay excluded.
- Docs folders probably share this through upstream code; not tested.

**6. A trashed doc can be missing from the Trash page entirely.**

- Where: `CORE/desktop/pages/workspace/trash-page.tsx:196-198`. The flat list hides ids recorded in `docIds`, while the folder row shows its current contents.
- Steps: A trashes folder F with doc D while B moves D from F to G, then sync.
- User sees: D is in Trash but neither in the flat list nor under F. It reappears once F is restored or deleted.
- REPRODUCED at service level, `trash-move.spec.ts`, with the page's filter copied into the spec: `trashed: true left out of flat list: true shown in folder: false`.
- Fix: build `inFolders` from `f.folder.docIdsInside()` instead of `f.docIds`.

**7. In split view, Ctrl+A can select the other list.**

- Where: `CORE/components/explorer/use-select-all-shortcut.ts:22-33`. Each mounted list adds a window listener, and the first to run wins whichever side is active.
- Steps: open All docs and a canvas list side by side, then press Ctrl+A in the second one.
- User sees: the first list is selected and shows its bulk actions, including delete.
- REPRODUCED for the hook with two test lists, `select-all.spec.tsx`: `SPLIT left [ 'canvas-1', 'canvas-2' ] right []`.
- Same hook: a doc shown in two groups is counted twice (`GROUPED [ 'doc-1', 'doc-2', 'doc-1' ]`).
- Fix: return early unless `useIsActiveView()` is true, and dedupe ids with a `Set`.

## Low

**8. Alt+Up/Down can move the caret into a note that page mode does not show.**

- Where: `BS/blocks/note/src/section-keymap.ts:42` (`blocksInOrder`) walks all notes, including edgeless-only ones, which page mode hides (`BS/blocks/root/src/page/page-root-block.ts:411`).
- User sees (inferred): the caret disappears.
- REPRODUCED for the key handler with a stubbed editor, `section-jump.spec.ts`: `SECTION caret now in hidden note: true`.
- Fix: skip `NoteDisplayMode.EdgelessOnly` notes in page mode.

**9. The command "Open account settings" opens an empty Settings page.**

- Where: `CORE/commands/affine-navigation.tsx:132-139` opens tab `account`. The fork removed it, so `CORE/desktop/dialogs/setting/general-setting/index.tsx` returns `null`.
- TRACED. Fix: remove the command.
- Same pattern, not confirmed reachable: `workspace:members` (`CORE/modules/at-menu-config/services/index.ts:566`) and `workspace:integrations` (`CORE/blocksuite/database-block/calendar/workspace-calendar-source.ts:289`) have no page either.

**10. Ctrl+W on a single pinned tab replaces its content with Home.**

- Where: `CORE/modules/workbench/services/desktop-state-synchronizer.ts:98` does not check `pinned`. The tab header hides the X for pinned tabs, and `closeTab()` ignores them.
- TRACED. Fix: add a pinned check to that branch, so it falls through to hiding the window as before.

## Checked and found sound

- A canvas always appears in the tree, even if its folder is missing or trashed.
- Moving a folder into its own descendant is blocked on one device.
- Trashing and restoring a canvas folder keeps its children and returns it to its old parent, or to the root if that is gone.
- Adding a canvas to a folder another device is trashing leaves the canvas visible.
- By reading: drag-and-drop targets, canvas exclusion from doc lists, first-run workspace creation, the nested-list paste fix, and the icon picker names (all 12 exist).

## Not reached

- Whether importing an AFFiNE file that contains AI chat blocks (`affine:embed-ai-chat`, schema removed) still works.
- `resolveFolder` in the canvas service accepts a trashed folder as parent. The UI seems to prevent it; I did not find a way to trigger it.
- Anything on Android or in a real Electron window.
