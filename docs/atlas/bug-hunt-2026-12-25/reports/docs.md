# Docs, journals and finding things · 25 December 2026

> **All findings here are fixed** (25 December 2026). IDs in [RESULTS.md](../RESULTS.md): findings 1 to 10 are N1 to N10.

Scripts are in `docs/` next to this folder (run with node 22, for example `node docs/row390.mjs`).

## Findings

### 1 · medium · CSS · The "..." button of every row in All docs is cut off on a phone

- Where: packages/frontend/core/src/components/explorer/docs-view/doc-list-item.css.ts:112 (`listBrief`, `minWidth: 200`)
- Trigger: open All docs at 390 px (or 360, 430), list view.
- User sees: icon, title, date and star; the "..." button lies past the row and is clipped, so there is no visible way
  to rename, delete or move a doc. Only a long press (context menu) still reaches the menu.
- Evidence: REPRODUCED, `docs/row390.mjs`. The row ends at x=374 and clips (`overflow: hidden`); the button is at 372
  to 396. At 360 px: row ends 344, button 372 to 396. At 430 px: row ends 410, button 382 to 406.
- Fix: `minWidth: 0` for `listBrief` when `list-view-root` is 480 px or narrower.

### 2 · low · LOGIC · "Today" stays on yesterday's journal after midnight

- Where: packages/frontend/core/src/desktop/pages/workspace/journals/index.tsx:29 and :96,
  packages/frontend/core/src/blocksuite/block-suite-editor/journal-doc-title.tsx:34
- Trigger: leave Journals (or the journal of today) open over midnight, as a desktop app that is never closed does.
- User sees: the next morning the page still says "Feb 28, 2028 Today", and "Create journal" makes the journal of
  yesterday. A press on Journals in the sidebar corrects the placeholder page.
- Evidence: REPRODUCED with a moved clock, `docs/journal.mjs`: at 08:08 on 29 February the page reads "Feb 28, 2028Today".
- Fix: render these two places again when the day changes (a timer to the next midnight and a check on focus).

### 3 · medium · CSS · One wide table makes the whole doc wider than its pane, so all text is cut at the right edge

- Where: packages/frontend/core/src/desktop/pages/workspace/detail-page/detail-page.css.ts:54 (`display: 'table !important'`,
  and the fork's `@media screen and (max-width: 640px)` that cures it for phones only)
- Trigger: a doc with a Markdown table of 9 columns, in a window over 640 px whose doc pane is narrower than 944 px:
  1180 px or less with the sidebar open, 700 to 940 px without it, split view, right panel open, or 150 % zoom.
- User sees: title, text, code and the table run on under the right edge; ordinary sentences can be read only by
  scrolling the whole page sideways. The table does not scroll by itself.
- Evidence: REPRODUCED, `docs/wide3.mjs`, picture `docs/tablewide.png`. Width of the pane and of the page in it: window
  1180: 932/944, 1024: 776/944, 900: 652/944, 768: 768/944, 700: 700/944, 640 and less: equal. The same doc without the
  table is never wider than its pane (`docs/wide2.mjs`).
- Fix: use the `block` / `width: 100%` rule at every width, or decide by the width of the pane (container query), not
  by the width of the window.

### 4 · medium · LOGIC · A Markdown line break is dropped and glues two words together

- Where: blocksuite/affine/shared/src/adapters/markdown/delta-converter.ts (no matcher for the mdast node `break`)
- Trigger: import a .md file, or paste Markdown, with a line that ends in two spaces or a backslash, as addresses,
  poems and README files have.
- User sees: "Street 5␣␣⏎Hyderabad" becomes "Street 5Hyderabad". The import reports success.
- Evidence: REPRODUCED by paste (`docs/brk.mjs`) and by Import > Markdown files (`docs/imp.mjs`). AFFiNE's own code.
- Fix: convert `break` to a delta with "\n", as a soft break inside a paragraph is written on export.

### 5 · medium · LOGIC · Pasting Markdown text loses nested lists and breaks indented code, also for text copied from this app

- Where: blocksuite/affine/blocks/code/src/adapters/markdown/preprocessor.ts:67:
  `line.replace(/^ /, '&#x20;')`. Every indented line that does not start with "-" gets a text space instead of its indent.
- Trigger: paste as plain text (from a text editor, a terminal, or a field that keeps only text): `* a⏎  * nested`,
  `1. one⏎   1. sub`, a numbered step with an indented code block, or a paragraph and a code block indented by 1 to 3 spaces.
  Since the fork copies lists as Markdown with `*`, a nested list copied in this app has exactly that form.
- User sees: one bullet with the raw text "a⏎ * nested⏎ * deep"; a stray "```" under a code block in a list; and for a
  fence indented by one space the code block swallows the rest of the text, headings included.
- Evidence: REPRODUCED, `docs/nestcopy.mjs` (copy a nested list in the app, paste its text/plain into a second doc) and
  `docs/brk2.mjs` (7 forms). `- a⏎  - nested` works, because lines with "-" are skipped. Import of files is not affected
  (the preprocessor runs for pastes only). A paste inside the app uses the snapshot and is fine.
- Fix: replace the leading space only outside lists and fences: skip lines that start with `*`, `+`, a number or a fence,
  lines that close a fence, and lines after a list item.

### 6 · low · LOGIC · Export to HTML writes the title without escaping

- Where: blocksuite/affine/shared/src/adapters/html/html.ts:243
- Trigger: a doc called `List<String> in Java` or `a <b> c`, Export to HTML, open the file.
- User sees: the part in angle brackets is missing in the heading, or formats the rest. The body is escaped.
- Evidence: REPRODUCED, `docs/exp.mjs`: the file contains `<h1>తెలుగు / a:b*c?"<x>|</h1>`.
- Fix: escape `&`, `<` and `>` in the title.

### 7 · low · CSS · Quick search: the last results cannot be reached in a short window

- Where: packages/frontend/core/src/modules/quicksearch/views/cmdk.css.ts:47 (`height: min(330px, ...)`, no limit by window height)
- Trigger: open quick search with less than about 470 px of height: phone with the on-screen keyboard, phone in landscape,
  a small window or 200 % zoom.
- User sees: the lower part of the list is under the edge of the window and does not scroll into view; End selects a
  result that is not visible.
- Evidence: REPRODUCED, `docs/cmdk.mjs`. 390 x 330: dialog 43 to 463, last item at 411 to 455, window ends at 330.
  1280 x 400: last item at 420 to 464.
- Fix: limit the list to the window as well, for example `min(330px, calc(100dvh - 140px), ...)`.

### 8 · low · LOGIC · Enter does nothing in "Save as new collection" and every other small name dialog

- Where: packages/frontend/component/src/ui/modal/prompt-modal.tsx:79 (`onKeyDown` handles only Escape; no `onEnter`)
- Trigger: Collections > New collection, type a name, press Enter.
- User sees: nothing happens; the dialog stays until Save is clicked. New tag, folder and workspace names accept Enter.
- Evidence: REPRODUCED, `docs/tb.mjs`: Enter twice, dialog still open; a click on Save creates the collection. AFFiNE's own code.
- Fix: pass `onEnter` to the input that confirms and closes when the name is not empty.

### 9 · low · LOGIC · A double click on "New doc" of the Home page makes two docs

- Where: packages/frontend/core/src/desktop/pages/workspace/home/index.tsx:46
- Trigger: double click (or a quick second tap on a phone) on "New doc".
- User sees: two "Untitled" docs in All docs, one of them never opened.
- Evidence: REPRODUCED, `docs/tmpl.mjs` (one "Untitled" before, three after). "Create journal" is guarded and makes one.
- Fix: guard it as `createJournal` does, or disable the button after the first press.

### 10 · high · LOGIC · After pasting a link to a doc, everything typed next is lost

- Where: blocksuite/affine/shared/src/adapters/middlewares/paste.ts:331 (`focusPasted`, `index: this.lastIndex`) and :552
  (`tr.focusPasted(); tr.convertToLinkedDoc();`)
- Trigger: "Copy link" in the toolbar of a doc link (or "Copy link to block"), Ctrl+V in a doc, go on typing.
- User sees: the link appears as a doc link, but the text typed after it and Enter do nothing until the user clicks into
  the text again. A second paste instead writes about 74 empty lines into the paragraph before the second link.
- Evidence: REPRODUCED with the app's own button and the real clipboard, `docs/enter3.mjs`: paste, then type " typed after
  it", Enter, "next line": the doc still holds only the link. `docs/enter2.mjs`: the caret is stored at index 75 (length of
  the address) in a text of length 1; after a second paste the text is link + 74 x "\n" + link. Also with text before the
  link ("see " + link) and 2.5 s after the paste. A web address and a link chosen with "@" are fine. AFFiNE's own code.
- Fix: the address becomes one character in `convertToLinkedDoc`, so set the caret after that step, with the index reduced
  by the length that was replaced (or at least limited to `text.length`).

## Checked and found sound

- Shortcuts in the web build: bold, italic, underline, strike, inline code, headings 1, 2 and 6, body text, code block,
  align left, center and right, Alt+Left/Right, move block up and down, undo, redo, sidebar, quick search, page/edgeless,
  back and forward. Ctrl+A in All docs selects all rows, Escape ends it.
- Quick search in Telugu, Hindi, Arabic, Japanese, emoji and with `C++ C# $100 50% a_b (50% off)`: right doc, title and
  body, also with half a word. Long titles are shortened.
- Links to a doc and to a block, backlinks, rename of a linked doc, move to Trash while the doc is open.
- Export to Markdown, HTML, PNG and snapshot (Telugu names, forbidden characters in the file name). Import of three
  Markdown files, one empty. Reload directly after typing kept the text (0, 150, 500, 1200 ms).
- Journal of 29 February 2028, a double click on "Create journal" makes one journal.
- 390 px: doc page, home, journals, empty tags and collections, slash menu, @ menu, properties, display and filter menu,
  selection bar, text toolbar (scrolls; its right 8 px are outside the window). Dark: doc with code, table, quote, callout,
  journal page.
- Read: heading jump, alignment, Markdown copy, `updateExplorerGroups`, snapshot import, journal creation date at month end.

## Not reached

- Split view, Ctrl+N, find in page and PDF export (Electron only; finding 3 in split view follows from the pane width).
- Android build and a real on-screen keyboard. A journal of one day made on two devices.
- Page and journal templates in use, sorting, grouping and filters with results, rules of collections, tag rename and
  delete, the calendar in the side panel, import of HTML and Notion files, attachments, very many docs, undo of a title.

## Old names seen

- packages/frontend/i18n/src/resources/en.json (and the other languages): 696 "thank you for choosing Tessera Atlas"
  after every import (seen on screen, with a link to give feedback on Discord), 669, 671, 684, 688, 690 (import list and
  tooltips), 888 (tooltip of a link property).
- blocksuite/affine/widgets/linked-doc/src/import-doc/import-doc.ts:196 and :223 (AFFiNE).
- Pictures in slash menu tooltips, the word AFFiNE is drawn in them: blocksuite/affine/blocks/bookmark/src/configs/tooltips.ts:10,
  embed-doc/src/embed-linked-doc-block/configs/tooltips.ts:28, and in embed/src: embed-figma-block:12, embed-github-block:12,
  embed-html-block:16 and :17, embed-loom-block:16 (each `configs/tooltips.ts`).
