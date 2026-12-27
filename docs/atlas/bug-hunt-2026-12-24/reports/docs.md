> **Checked on 24 December 2026.** All tests were run a second time and the code behind every finding was read. IDs in RESULTS.md: findings 1 to 6 are N1 to N6.

# Bug hunt 24 December 2026: docs, lists, navigation, canvases

Branch `atlas` at `bb2971a574`. Six findings: 3 medium, 3 low. No tracked file was changed.

Tests: `.atlas-sync/resume/bug-hunt-2026-12-24/docs/*.spec.{ts,tsx}`, run with `t.sh docs`. A failing test means the bug is there. In the last full run 9 tests failed (the bugs) and 6 passed (the controls). Every test was run at least twice.

## 1. Medium: a web address copied from a doc is broken when it has `&` or `_`

- **Where:** `blocksuite/affine/foundation/src/clipboard.ts:37` and `:65`
- **Trigger:** Paste `https://www.google.com/search?q=a&hl=en` into a doc. Select it, press Ctrl+C, and paste it into a browser or a chat.
- **User sees:** `https://www.google.com/search?q=a\&hl=en`. The added backslashes make it a different address.
- **Evidence:** REPRODUCED, `link.spec.ts` and `copy.spec.ts`.
  - Expected `https://github.com/o/my_repo`, received `https://github.com/o/my\_repo`.
  - Expected `https://example.com/a_b?x=1&y_z=2`, received `https://example.com/a\_b?x=1\&y\_z=2`.
  - Controls: an address without a link copies correctly, and AFFiNE's own adapter returns the linked address unchanged. So this comes from the fork.
- **Why:** The fix for C4 skips Markdown only when the text has no attributes at all. A pasted address always gets a `link` attribute, so it still goes through Markdown escaping.
- **Fix:** In `unformattedText`, treat a piece of text whose `link` equals its own text as plain. Also do not escape such an address when the rest of the selection needs Markdown.

## 2. Medium: Delete also trashes selected docs that the list no longer shows

- **Where:** `packages/frontend/core/src/desktop/pages/workspace/all-page/all-page.tsx:174`
- **Trigger:** In All docs press Ctrl+A. Click a pinned collection, or set a filter, so that fewer docs are listed. Click the bin in the toolbar and confirm.
- **User sees:** The list shows only the collection's docs, but all docs selected before go to Trash. The dialog and the toolbar show the higher number and nothing else hints at it. The docs can be restored from Trash.
- **Evidence:** REPRODUCED, `hidden-selection.spec.tsx`. Expected `['doc-1']` in Trash, received `['doc-1', 'doc-2', 'doc-3']`. The control, which selects after opening the collection, trashes only `doc-1`.
- **Limits of the test:** The All docs page, the doc list, the selection and Ctrl+A are the real code. The services, the page header, the row component and the pinned collection button are stand-ins.
- **Why:** A new result only replaces the groups: `explorerContextValue.groups$.next(result.groups)`. The selection stays. The Canvas page already handles this (`canvas/contents.tsx`, "A canvas that left this folder must not be deleted with the selection").
- **Origin:** The missing step is AFFiNE's. The fork's Ctrl+A makes it easy to hit.
- **Also:** The tag page has the same line (`tag/index.tsx:96`), and `TagDetail` has no `key`, so a selection should survive a switch to another tag. Read only, not tested.
- **Fix:** When new groups arrive, keep only the selected ids that are still listed and reset the Shift anchor, as the Canvas page does. A shared helper would cover All docs, tags and collections.

## 3. Medium: two doc folders vanish when two devices move them into each other

- **Where:** `packages/frontend/core/src/modules/organize/entities/folder-node.ts:34`
- **Trigger:** Device A moves folder "Work" into "Ideas". Before the sync, device B moves "Ideas" into "Work". Then both sync.
- **User sees:** Both folders, with everything filed in them, are gone from Folders in the sidebar on both devices. The docs are still in All docs, but the app has no way to get the folders back.
- **Evidence:** REPRODUCED, `folder-cycle.spec.ts`. Expected `['Ideas', 'Work']`, received `[]`. The control, where one device moves a folder, keeps both on both devices.
- **Why:** The tree is built from the top level down. Folders that contain each other cannot be reached from there.
- **Origin:** AFFiNE's own code. It is reported because the folder structure is lost to the user. This is the case C5 left open ("The docs' Folders can have the same bug; that was not looked at").
- **Fix:** Show one folder of such a loop at the top level, chosen the same way on every device, as `buildCanvasTree` does in `modules/canvas/tree.ts` with `cycleHead`.

## 4. Low: a word copied from a heading or list item gets Markdown marks and backslashes

- **Where:** `blocksuite/affine/foundation/src/clipboard.ts:29-30` and `:65`
- **Trigger:** Select only `my_file` inside a heading, or `npm_config_x` inside a list item. Copy it and paste it into a terminal or a search field.
- **User sees:** `## my\_file` or `* npm\_config\_x`. Inline code arrives with its backticks.
- **Evidence:** REPRODUCED, `copy.spec.ts`. Expected `my_file`, received `## my\_file`. Expected `npm_config_x`, received `* npm\_config\_x`.
- **Note:** Marks on whole headings and lists are intended. For part of one line they are not useful, and the backslashes are wrong in either case. The user may see this as a choice, so ask before changing it.
- **Fix:** When the selection lies inside one block, copy its text as it is.

## 5. Low: "Move up" does nothing when the block itself is selected

- **Where:** `blocksuite/affine/blocks/note/src/move-block.ts:78`
- **Trigger:** Press Esc so that the block is selected, then Ctrl+Alt+Up.
- **User sees:** Nothing moves. Ctrl+Alt+Down works, and so does Ctrl+Alt+Up with the caret in the text.
- **Evidence:** REPRODUCED, `move-block.spec.ts`. Expected `BAC`, received `ABC`. Both controls pass. The store and the actions are real, the view and the selection are stand-ins.
- **Why:** The call passes `false` for "insert before", so the block is put after the previous one, where it already is.
- **Origin:** AFFiNE's own code. The fork now lists the shortcut in Settings (`use-shortcuts.ts:195`).
- **Fix:** Pass `true`, as the branch for a text caret does.

## 6. Low: the listed shortcut "Copy private link" does nothing

- **Where:** `packages/frontend/core/src/components/hooks/affine/use-register-copy-link-commands.tsx:50`
- **Trigger:** Open a doc and press Ctrl+Shift+C, as listed in Settings, Keyboard shortcuts.
- **User sees:** Nothing: no link is copied and no message appears.
- **Evidence:** READ. `const isCloud = workspaceMeta.flavour !== 'local';` (line 23), then `isActiveView && isCloud && onClickCopyLink(...)`. Workspaces in this app are local, so the last part never runs. The shortcut is listed in `use-shortcuts.ts`.
- **Fix:** Remove it from the shortcut list and do not register it, or let it copy a link that this app can open.

## Checked and found sound

Read in the code, without tests of my own unless stated.

- **Canvases:** the canvas mode is forced everywhere and the switch to page mode is hidden. Canvases without a note count as empty correctly. Drop targets, the move menu, duplicating into the same folder, tabs and split view behave as intended.
- **Collections and tags:** rules leave canvases out, a hand-picked canvas stays in, and the tag page shows canvases.
- **Templates:** a page or journal made from a canvas template does not become a canvas.
- **Removed AI features:** no leftover entries found in the starter bar, the header menu, the preview of links, peek view and the audio player. Existing audio notes keep their block type.
- **Editor:** the paste change, the page-width toolbar on phones, the message for files over 2 GB and the doc icon picker.
- **Navigation:** closing the last tab or view shows Home. Tab order, pinning and the choice of the next tab after closing are consistent. Folders of canvases cannot be dropped on tabs or split view.
- **Ctrl+A:** listens only on the active side, and not in text fields or under dialogs. C7 is fixed correctly.
- **Unchanged from AFFiNE:** the modules for journals, quick search and the search index were compared with the fork point only. They were not hunted for AFFiNE's own bugs.

## Not reached

- **Running app:** nothing was tried in a real window. Focus, scrolling, drag and drop and menus were only read.
- **Import and export:** no run with real Markdown, HTML, Notion or clipper files, nor with PDF and PNG. Open question: the snapshot export of a canvas may come back as a page.
- **Export in split view:** `use-export-page.ts` takes the first editor on the page, so PNG may export the other side. This is AFFiNE's code and was not tested.
- **Journals:** duplicates from two devices, week start and midnight were not tested.
- **Switch workspace (Ctrl+Shift+O):** with the sidebar closed the menu may open outside the window. Not confirmed.
- **Alignment (Alt+Left/Right) with whole blocks selected:** `updateBlockAlign` reports failure although it worked, so the guard against running twice does not apply. No wrong result was shown.
- **Slash menu and @ menu:** not checked entry by entry. Deep links and restoring tabs after a restart were only read in part.
