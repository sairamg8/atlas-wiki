# Canvas, folders of the sidebar and Trash

> **All findings here are fixed** (25 December 2026). IDs in [RESULTS.md](../RESULTS.md): findings 1 to 11 are C1 to C11.

Hunter `canvas`, 25 December 2026, branch `atlas` at afa6e09952. Scripts are in `canvas/`, next to this folder.
Run them with Node 22, for example `node canvas/perm2.mjs`.

## Findings

### 1 · medium · LOGIC · Trash has no Restore and no Delete button until a doc was opened once

- **Where:** `packages/frontend/core/src/desktop/pages/workspace/trash-page.tsx:110-112` reads `isAdmin$` and `isOwner$`,
  but nothing on this page loads them. They stay `null`, so `canManageTrash` is false.
- **Trigger:** A workspace on a device where no doc and no doc menu was opened yet: a new one, or one that just came
  from Drive. On the Canvas page make a folder, delete it, open Trash.
- **User sees:** The folder in Trash without Restore and Delete permanently. Waiting and a reload do not help.
  After any doc or canvas was opened once, the buttons are there for good.
- **Evidence:** REPRODUCED, `canvas/perm2.mjs`: "nothing" and "todos" give 0 Restore buttons and `isOwner$` null, "open
  canvas" and "open doc" give 1 and true. `canvas/perm.mjs`: still 0 after 5 seconds and after a reload.
- **Fix:** Call `permissionService.permission.revalidate()` in an effect of `TrashPage`, as
  `delete-leave-workspace/index.tsx:53` does.

### 2 · medium · CSS · On phones up to about 400 px the buttons of canvas and doc rows are cut off, in Trash also Restore

- **Where:** `packages/frontend/core/src/components/explorer/docs-view/doc-list-item.css.ts:105` (`listBrief`,
  `minWidth: 200`), with the date, the star and the menu button beside it.
- **Trigger:** Open Canvas or All docs in the list view at 360 or 390 px.
- **User sees:** Date and star, but no "⋮" button. Only a long press on the row still opens Move, Duplicate and Delete.
  Folder rows on the same page do show their button. In Trash the row has three buttons: Restore is completely outside
  the window and Delete permanently is cut, and a long press gives no menu there. The only way is to open the doc and use
  the bar in it.
- **Evidence:** REPRODUCED, `canvas/rowcut.mjs`: the button is at x 372 to 396. At 360 px it is outside the window, at 390
  and 400 px a click there hits another element, at 412 px it works. Picture `canvas/canvas-390d.png`.
  `canvas/trashrow.mjs`: Restore is at x 404 to 428 and Delete at 372 to 396, neither can be hit at 360 or 390 px.
- **Fix:** A smaller `minWidth` for `listBrief` in a narrow `list-view-root` container, for example 100 px below 480 px, and
  no date column in Trash there (three buttons need 32 px more than the other lists).

### 3 · medium · CSS · On a phone a folder in Trash shows no name at all

- **Where:** `packages/frontend/core/src/desktop/pages/workspace/trashed-folders.css.ts:66-71` (`meta`, `flexShrink: 0`)
  next to `name` at line 60, which gives way down to 0 px.
- **Trigger:** Delete a folder, open Trash at 390 px or in a narrow split view.
- **User sees:** "1 canvas · deleted 25/12/2026, 09:27:40", Restore and Delete, but not which folder it is. With several
  folders in Trash they cannot be told apart, and Delete permanently is one tap away.
- **Evidence:** REPRODUCED, `canvas/ui2.mjs trash390`: the name "Kitchen plans" needs 90 px and gets 0. Picture
  `canvas/trash-buttons-390.png`.
- **Fix:** Let `meta` shrink with an ellipsis, or put it on a line below the name in a narrow container.

### 4 · low · LOGIC · Restoring a folder pulls a canvas out of the folder it was moved to in the meantime

- **Where:** `packages/frontend/core/src/modules/canvas/services/canvas.ts:135-137`: `moveCanvas` ignores the link inside the
  trashed folder and makes a second one. `tree.ts:79` then shows the canvas at the first link it meets.
- **Trigger:** Delete a canvas folder. Open one of its canvases from Trash and restore only that one. Move it to another
  folder. Later restore the old folder.
- **User sees:** The canvas has left the folder the user chose and is back in the old one, if that one is listed first.
- **Evidence:** REPRODUCED, `canvas/ui2.mjs trashinside`: "moved to long" shows it in the new folder, "folder restored" shows
  it in "Level 2 folder" again. The restore button was clicked, move and folder restore went through the services.
- **Fix:** In `moveCanvas`, also remove the links of this canvas that lie in a trashed canvas folder.

### 5 · medium · CSS · "Move to folder" leaves the left edge of a phone screen, so folder names are cut

- **Where:** `packages/frontend/core/src/components/canvas/move-menu.tsx:59` (`subContentOptions` sets only a height).
- **Trigger:** 390 or 360 px, Canvas page, "⋮" of a folder, Move to folder. One folder has a name of 23 letters or more.
- **User sees:** The list starts outside the window. All rows lose their icon and the start of their name, and it cannot be
  scrolled sideways. This menu exists because dragging is hard on phones.
- **Evidence:** REPRODUCED, `canvas/move.mjs`: with "Kitchen renovation 2027" the menu starts at x -44, and "Top level" at -4.
  With a very long name or eight levels it starts at -183 and most names are gone (`canvas/ui3.mjs phoneMenus`, picture
  `canvas/movemenu.png`).
- **Fix:** Give the list a `maxWidth` such as `min(280px, calc(100vw - 32px))`, cut names with an ellipsis, cap the indent,
  and let the submenu overlap its parent (`collisionPadding` alone does not move it over the parent menu).

### 6 · low · CSS · A long folder name without spaces runs out of the delete dialog

- **Where:** `packages/frontend/core/src/components/hooks/affine/use-canvas-actions.ts:65`, and the same title in
  `navigation-panel/nodes/folder/use-delete-folder.ts:52` and `trashed-folders.tsx:85`. The dialog title does not wrap words.
- **Trigger:** Delete a folder with a name such as a long file name or address.
- **User sees:** The title is cut at the edge of the dialog, together with the closing quote and question mark.
- **Evidence:** REPRODUCED at 390 px, `canvas/ui3.mjs phoneMenus`, picture `canvas/delmodal.png`.
- **Fix:** `overflowWrap: 'anywhere'` on the title of the modal.

### 7 · high · CSS · Trash does not scroll: with many folders the rest of the page cannot be reached

- **Where:** `packages/frontend/core/src/desktop/pages/workspace/trash-page.css.ts:12-18` (`body` has a fixed height and no
  scrolling) with `trashed-folders.css.ts:5` (`section`) above the docs list. The container around it hides what is too much.
- **Trigger:** Open one folder in Trash that holds 23 or more docs or canvases (1280x800), or have about 19 folders there.
- **User sees:** The list ends at the window edge. The mouse wheel does nothing, there is no scrollbar. The folders below and
  all docs in Trash cannot be seen, restored or deleted.
- **Evidence:** REPRODUCED, `canvas/manytrash.mjs`: with 40 folders the last folder is at y 1333 and the doc at y 1376 in a
  window of 720 px, before and after turning the wheel. The only overflowing boxes are `visible` and `hidden`.
  `canvas/expandtrash.mjs`: of 30 canvases in one open folder 22 can be seen, and none of the 20 loose docs below. Closing
  the folder brings the loose docs back, but the last 8 canvases of the folder can never be seen.
- **Fix:** Pass the folders to `DocsExplorer` as its `leadingGroup`, as the Canvas page does, or give the page body
  `overflowY: 'auto'` and the docs list a minimum height.

### 8 · low · LOGIC · A double click on Restore in Trash also restores the next folder

- **Where:** `packages/frontend/core/src/desktop/pages/workspace/trashed-folders.tsx:67` (`restore`) and line 136.
- **Trigger:** Two folders or more in Trash, double click on Restore of the first one.
- **User sees:** Two folders leave Trash. The first click removes the row at once, the next row moves under the pointer and
  gets the second click.
- **Evidence:** REPRODUCED, `canvas/dblrestore.mjs`: Trash held Kitchen, Garden, Old; after one double click only Old is left.
- **Fix:** Ignore a click whose `event.detail` is above 1.

### 9 · low · LOGIC · A double click on "New canvas" makes two canvases

- **Where:** `packages/frontend/core/src/components/hooks/affine/use-canvas-actions.ts:25-36`, used by the Canvas page header.
- **Trigger:** Double click on the blue "New canvas" button of the Canvas page.
- **User sees:** One canvas opens, a second empty "Untitled" stays behind in the folder.
- **Evidence:** REPRODUCED, `canvas/ui1.mjs crud`: 2 canvases after one double click.
- **Fix:** Ignore a click whose `event.detail` is above 1 in the header button.

### 10 · low · CSS · In the sidebar, names of canvas folders shrink to nothing from the eighth level on

- **Where:** `packages/frontend/core/src/desktop/components/navigation-panel/tree/node.tsx:515` (`level * 20px`, no limit),
  `node.css.ts:39` (`itemMain`, `width: 0`). AFFiNE code, but canvas folders start one level deeper than docs folders.
- **Trigger:** Folders in folders, sidebar at its normal width of 248 px.
- **User sees:** "L…" at the eighth level, then only icons. The tree does not scroll sideways. A wider sidebar helps.
- **Evidence:** REPRODUCED, `canvas/ui1.mjs theme`: the names get 47, 27, 7 and 0 px on levels 7 to 10. Picture
  `canvas/tree-dark.png`.
- **Fix:** Limit the indent, for example to six levels.

### 11 · low · CSS · A long folder name disappears from the path of an open canvas with a long title

- **Where:** `packages/frontend/core/src/desktop/pages/workspace/detail-page/canvas-path.css.ts:10-29` (`root` with
  `flexShrink: 3`, `step` with `minWidth: 0`).
- **Trigger:** A canvas with a very long title in a folder with a very long name, window 1024 or 768 px wide.
- **User sees:** "Canvas /" and then the title. The link to the folder that holds the canvas has no width.
- **Evidence:** REPRODUCED, `canvas/widths.mjs`, "doclong": the folder step is 0 px wide at 1024 and 768 px, but 50 px at 1280
  and 68 px at 390 px.
- **Fix:** A small minimum width for the last `step`, for example 48 px.

## Checked and found sound

Shown in the app unless it says "read":

- Create, name and rename a canvas folder on the page and in the sidebar: Enter twice, click away, Escape, long, Telugu, Arabic
  and emoji names. A new row does not ask for its name again after closing and opening the tree.
- Drag in the sidebar: canvas into a folder, folder into a folder, reorder, canvas to Favourites. A folder cannot go into itself
  (read).
- Trash a folder while its page is open: the page shows the top level. Restore puts subfolders and canvases back in order.
- Delete a docs folder from the sidebar and restore it. Restore one canvas out of a trashed folder: it goes to the top level.
- Duplicate a canvas: a canvas in the same folder. A canvas as a template: the new doc is a page.
- Canvas editor: frame, shape, connector, mind map, note, undo and redo of all of them, presentation. The toolbar and the zoom
  button do not overlap at 1280, 1024, 768, 600 and 390 px or in a window 420 px high.
- Canvas in peek view. Path in the header at 1280, 1024, 768 and 390 px with nested folders (long names: finding 11). Canvases side panel.
- Canvas page in list and card view, the sidebar tree and the phone sidebar, light and dark. The plus button on the search row.
- Not a bug: `workbench.open(…, { at: 'beside' })` shows the first doc twice in the browser. Split view exists only in the
  desktop app, which uses another router.

## Not reached

- Split view in the desktop app itself. Canvas headers were only measured in panes about 340 px wide.
- Several canvases selected at once and deleted or moved. Tags and collections in the sidebar. 100 canvases or more.
- 125 to 200 % zoom as such; only the widths that it leads to. On-screen keyboard with a dialog open.
- A failed write, and two devices at once (covered by earlier hunts, and by the Drive hunter).

## Old names seen

- `blocksuite/affine/widgets/linked-doc/src/import-doc/import-doc.ts:223`: "Migrate from other versions of AFFiNE?" (read)
- Preview pictures with AFFiNE in them, all `configs/tooltips.ts` below `blocksuite/affine/blocks/` (read):
  `bookmark/src/` :10 "Learn about AFFiNE", `embed-doc/src/embed-linked-doc-block/` :28 "What's AFFiNE?",
  `embed/src/embed-html-block/` :16-17 "AFFiNE", "@AFFiNEOfficial", `embed/src/embed-figma-block/` :12 "AFFiNE Design System",
  `embed/src/embed-github-block/` :12 "AFFiNE", `embed/src/embed-loom-block/` :16 "AFFiNE Team".
- No old name in the text of the Canvas page, the sidebar tree or Trash. The menus take their text from the i18n files, which
  were not searched here.
