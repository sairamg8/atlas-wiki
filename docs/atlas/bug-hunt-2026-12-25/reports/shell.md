# Shell: sidebar, tabs, settings, quick search, shared UI (25 December 2026)

> **All findings here are fixed** (25 December 2026). IDs in [RESULTS.md](../RESULTS.md): findings 1 to 14 are S1 to S14.

Scripts and pictures: `shell/` of this folder. Run with `node <script>` as the brief says. Paths start at
`packages/frontend/` unless they say otherwise.

Note for the other hunters: `open({ dark: true })` of tools/look.mjs did not give a dark page here. A light picture
of "dark" is not an app bug: the system theme follows once `emulateMedia` changes. `shell/sl.mjs` sets
`localStorage.theme = 'dark'` and reloads.

## Findings

### 1 · medium · LOGIC · A doc that was deleted for good opens as a blank page

- Where: `core/src/desktop/pages/404/index.tsx:39-44`, `component/src/components/not-found-page/not-found-page.tsx:41-77`,
  used by `core/src/desktop/pages/workspace/detail-page/detail-page.tsx:447` and
  `core/src/modules/peek-view/view/doc-preview/doc-peek-view.tsx:208`.
- Trigger: make a page, move it to Trash, delete it there for good, press Back. The same with an address of an unknown doc.
- User sees: an empty page. No text, no "Back to my Content" button. Web shows AFFiNE's navigation bar above it. The
  desktop app has only an empty drag area there (`affine-other-page-layout/layout.tsx:33-34`, READ).
- Evidence: REPRODUCED, `gone.mjs`: after Back, `[data-testid=not-found]` has an empty innerHTML. `nf.mjs`: no message
  within 20 seconds. Pictures `gone.png`, `nf-*.png`. Cause: the fork passes `user={null}` and no `signInComponent`;
  `NoPermissionOrNotFound` then renders `signInComponent`, which is undefined. Upstream passed `<SignIn>`.
- In the web build an unknown workspace is blank too. Desktop and Android leave that page by themselves
  (`useLeaveMissingWorkspace`), so they do not have this second case.
- Fix: in 404/index.tsx always return `<NotFoundPage user={null} …>`.

### 2 · medium · CSS · In a low window the lower half of the sidebar cannot be reached

- Where: `core/src/components/root-app-sidebar/index.tsx` (first `SidebarContainer`),
  `core/src/modules/app-sidebar/views/sidebar-containers/index.css.ts:3-10` (fixed) and `:11-17` (the only part that scrolls).
- Trigger: a phone in landscape (800 x 360, 844 x 390), or a laptop at 200 % zoom (683 x 384).
- User sees: Search to Settings take 336 px and do not scroll. The list with Favorites, folders, Tags, Collections,
  Trash and Import gets what is left: 38 px at 390 high, 8 px at 360, 0 px at 330. At 300 px Settings is gone too.
  The three entries that the fork added (Todos, Habits, Canvas) take 102 px of this.
- Evidence: REPRODUCED, `low.mjs`, pictures `low-*.png`. The content of the list is 502 px high.
- Fix: below about 500 px height let the whole sidebar body scroll, instead of only the second container.

### 3 · medium · CSS · Quick search runs out of the bottom of a low window

- Where: `core/src/modules/quicksearch/views/modal.css.ts:28-37` (`padding: 13vh 16px 16px`),
  `core/src/modules/quicksearch/views/cmdk.css.ts:47` (`height: min(330px, …)`).
- Trigger: open Search in a window lower than about 480 px: a phone with the on-screen keyboard (Search focuses its
  field, and the Android window shrinks: `adjustResize`), landscape, or 200 % zoom.
- User sees: the panel stays 420 px high and its end lies below the window. The last results cannot be reached, not
  even by scrolling to the end.
- Evidence: REPRODUCED. `qs2.mjs`, 390 x 380: panel ends at 469 px; scrolled to the end, "Contact us" is at 418 to 462
  px, outside the window. `misc.mjs qs 640 360`: panel from 47 to 467 px. The keyboard itself was not tested.
- Fix: limit the list to the window, for example `min(330px, …, calc(87dvh - 106px))`.

### 4 · medium · LOGIC · A workspace whose name has a space at the end cannot be deleted by typing the name shown

- Where: `core/src/desktop/dialogs/setting/workspace-setting/preference/profile.tsx:69-77, 96-107` (saves the name untrimmed),
  `…/preference/delete-leave-workspace/delete/index.tsx:25` (`deleteStr === workspaceName`).
- Trigger: Settings, Preference, rename to "My notes " (phone keyboards add that space after a suggestion) or to a name
  with two spaces. Then Delete workspace and type "My notes".
- User sees: the dialog shows "My notes", because HTML folds the spaces. Delete stays grey, without a reason.
- Evidence: REPRODUCED, `ws.mjs`: name `"My  notes "`; typed "My notes": disabled; typed with the exact spaces: enabled.
  Creating a workspace trims its name (`utils/first-app-data.ts:16`), renaming does not.
- Fix: trim when renaming, and compare both sides trimmed with runs of spaces folded, for names that exist already.

### 5 · medium · LOGIC · The delete dialog stays armed after Cancel

- Where: `…/delete-leave-workspace/delete/index.tsx:22-25`, always mounted by `…/delete-leave-workspace/index.tsx:125`.
- Trigger: Delete workspace, type the name, Cancel. Press Delete workspace again.
- User sees: an empty field, but the red Delete button is active. One click deletes the workspace without typing.
- Evidence: REPRODUCED, `cmd.mjs del`, at 1280 and 390 px: `reopened: input "" delete enabled true`, picture
  `cm-del-390x330l-reopen.png`. AFFiNE's own code, listed because it is the only guard before data loss.
- Fix: clear `deleteStr` when `open` becomes false, or mount the dialog only while it is open.

### 6 · medium · CSS · On a phone in Arabic, Persian or Urdu the sidebar opens outside the window

- Where: `component/src/components/resize-panel/resize-panel.css.ts:22-38` (margin and translateX assume left to right).
- Trigger: narrow window (390 px), Settings, Appearance, Display language, "العربية". Open the sidebar.
- User sees: only the dark mask over the page. The sidebar is at x = 394 to 642 in a window of 390 px, so no page,
  workspace or setting can be chosen from it. Quick search needs the sidebar on a phone. A tap on the mask closes it.
- Evidence: REPRODUCED, `misc.mjs theme 390 844 l t` (real setting), picture `ms-theme-390x844l-arabic-app.png`, and
  `qs2.mjs`. At 1024 px the docked sidebar stays in the window.
- Fix: mirror the margin and the sign of translateX for `[dir=rtl]`, for both handle positions.

### 7 · medium · CSS · "New doc" lies under the right sidebar button at 769 to about 810 px

- Where: `core/src/desktop/pages/workspace/all-page/all-page-header.css.ts:4-20, 35-41` (the narrow layout asks for a
  window of at most 640 px and does not know the 248 px sidebar).
- Trigger: All docs with the sidebar open, window 769 to 810 px wide: a phone of 800 px in landscape, half a screen of
  1600 px, or 1024 px at about 130 % zoom. Not in the desktop app, where that button is in the tab bar.
- User sees: the button for the right sidebar covers the arrow of "New doc", and "Tags" touches the view buttons.
- Evidence: REPRODUCED, `gone.mjs`: overlap 44 px at 769, 33 at 780, 13 at 800, none at 820. Picture `low-800x360.png`.
- Fix: use a container query on the header (about 560 px) in place of the window query, or hide the view buttons there.

### 8 · low · LOGIC · A workspace can be renamed to nothing

- Where: `…/preference/profile.tsx:96-107`; `…/delete/index.tsx:24` uses `??`, which keeps an empty name.
- Trigger: clear the workspace name, press Enter.
- User sees: "Update workspace name success", the title "'s settings", a sidebar without a name, and "Deleting cannot be
  undone". Delete is active at once, because the empty field equals the empty name.
- Evidence: REPRODUCED, `ws.mjs`, pictures `ws-1280x800l-empty.png`, `ws-390x420d-empty-delete.png`.
- Fix: do not save a blank name; put the old one back.

### 9 · low · LOGIC · Enter does nothing in the dialog "Name your workspace"

- Where: `core/src/desktop/dialogs/create-workspace/index.tsx:59-67` (no `onEnter`).
- Trigger: workspace menu, Create workspace, type a name, Enter.
- User sees: nothing happens. The start page of the fork says "Press Enter to use …" for the same question, and works.
- Evidence: REPRODUCED, `ws.mjs`: dialog still open, still in the first workspace. A double click on Create makes one
  workspace only. The missing `onEnter` is AFFiNE's own.
- Fix: move `handleConfirm` up into the dialog and pass it to `RowInput` as `onEnter`.

### 10 · low · LOGIC · Settings pages cannot be chosen with the keyboard

- Where: `core/src/desktop/dialogs/setting/setting-sidebar/index.tsx:34-46` (a div with onClick, no tabIndex),
  `core/src/modules/app-sidebar/views/menu-item/index.tsx:52-61` (tabIndex 0, but no key handler).
- Trigger: Tab to "Settings" or "Import" in the sidebar, Enter. Or Ctrl+, and then Tab.
- User sees: Enter does nothing. In the dialog Tab never reaches the list of pages: on desktop only the Appearance page
  can be used, on a phone width only the close button.
- Evidence: REPRODUCED, `keys.mjs` (order of 14 Tabs) and `keep.mjs`. AFFiNE's own code. Sidebar links such as Todos
  take two Tabs each, and Enter works on the first only.
- Fix: render the settings entries as `<button>`; in MenuItem run onClick for Enter and Space when it is no link.

### 11 · low · LOGIC · "What's new" in quick search opens the release notes of AFFiNE

- Where: `core/src/commands/affine-help.tsx:20-30`; address in `tools/utils/src/build-config.ts:53, 67, 74, 82`.
- Trigger: Ctrl+K, "What's new".
- User sees: GitHub releases of toeverything/AFFiNE; in a stable build `https://affine.pro/what-is-new`.
- Evidence: REPRODUCED with `window.open` replaced, so nothing was loaded: `keep.mjs`. The stable address is READ.
- Fix: remove the command, or open the About page as "Contact us" does.

### 12 · low · LOGIC · A failed create or delete of a workspace hides the reason

- Where: `core/src/desktop/dialogs/create-workspace/index.tsx:95-100` ("please try again later."),
  `…/delete-leave-workspace/index.tsx:84-87` (title only).
- Trigger: create or delete a workspace while the disk is full or the database is locked.
- User sees: "Failed to create workspace" or "Failed to remove workspace", no cause. The start page shows the real text.
- Evidence: READ. Both catch blocks write the error to the console only. Project rule 478 asks for the real text.
- Fix: put the message of the error into `message`.

### 13 · low · CSS · Import: the names of the formats are cut at 390 px

- Where: `core/src/desktop/dialogs/import/styles.css.ts:127-138` (nowrap, overflow hidden, no ellipsis).
- Trigger: Others, Import on a phone.
- User sees: "Markdown with me", "Notion (Experimen", "Obsidian Vault (Exp", "Bear (.bear2bk) (Ex". The dialog is only
  273 px wide in a window of 390 px. Up to 109 px of the text are missing.
- Evidence: REPRODUCED, `misc.mjs qs 390 420 d t`, picture `ms-qs-390x420d-import.png`.
- Fix: let the label wrap, or make the dialog as wide as the window allows.

### 14 · low · CSS · Switches that are on have no knob in Arabic, Persian and Urdu

- Where: `component/src/ui/switch/index.css.ts:33-53` (`:before` has no `left`, translateX is positive).
- Trigger: display language "العربية", Settings, Appearance.
- User sees: a plain blue pill. The knob starts at the right edge and is moved out of the pill.
- Evidence: REPRODUCED, picture `ms-theme-390x844l-arabic.png`. AFFiNE's own code.
- Fix: `left: 0` on `:before`, or a negative translateX for `[dir=rtl]`.

## Question: splitViewRoot 10 px past the right edge

Nobody can see it. `core/src/modules/workbench/view/split-view/split-view.css.ts` gives the root `padding: 0 10px` and
`margin: 0 -10px`, so that the 10 px resize handles have room. The panel inside ends exactly at the window edge (248 to
1280 at 1280 px), no parent gets a scroll width at rest and nothing scrolls. The hint of `layoutProblems` is false here.

## Checked and found sound

- Start page, name form and Settings card at 1280, 1024, 768, 640 x 400 and 390 px.
- Settings: every page at 1280, 768 x 512 and 640 x 400, without overflow; long mixed Telugu, Arabic and Latin name; the
  back bar on a phone. In the list at 768 px three titles end in "…", with a tooltip.
- `/workspace/<id>/settings` ends on All docs with the settings open.
- Delete dialog with a 64 character name at 390 x 330: all buttons inside the window.
- Workspace menu and create dialog at all four widths. Delete one of two workspaces, delete the last one: start page.
- Right sidebar from 1280 to 769 px and at 390 px: inside the window, opens and closes.
- Floating sidebar: mask, order of layers, closes after a link. Ctrl+/ and Ctrl+, work.
- Back and forward over All docs, Todos, Trash. `/home`, `/tag` and `/collection` open.
- Theme: dark, light, system switch at once. Language menu stays in the window.
- Text contrast below 2.6 : 1 on the settings pages: only "Get started" while it is disabled, and "WARNING MESSAGE" in
  dark (2.32) on the Experimental features page.

## Not reached

- Split view, tab bar, closing the last tab: Electron only, code read in part, not run.
- Date picker, long error text in the notification center, dragging the sidebar width, reduced motion, theme editor
  after a change (canary builds only; at 390 px its right half is cut).
- Real on-screen keyboard, Android safe areas, the stable build. Zoom was tested as a smaller window only.
- `deviceScaleFactor` above 1, focus rings by eye, focus after a dialog closes: it went to `body` after the create
  dialog and quick search in the web build, not followed further.

## Old names seen

AFFiNE, visible text or link:

- `core/src/desktop/dialogs/setting/general-setting/about/index.tsx:48-51` "Built on AFFiNE" (kept for the licence)
- `core/src/desktop/dialogs/setting/general-setting/about/upstream.tsx:64, 164, 166, 185` "AFFiNE updates", "Follow AFFiNE releases"
- `core/src/desktop/dialogs/setting/general-setting/backup/import-workspace.tsx:31` "exported from Tessera Atlas or AFFiNE"
- `core/src/desktop/dialogs/setting/general-setting/editor/edgeless/docs/note.json:112` sample text in the editor settings
- `core/src/desktop/dialogs/setting/general-setting/experimental-features/index.tsx:102-106` feedback links to AFFiNE
- `core/src/commands/affine-help.tsx:27` "What's new", see 11
- `core/src/components/affine/affine-error-boundary/error-basic/error-detail.tsx:145` and
  `component/src/components/page-detail-skeleton/index.tsx:51` "contact us" goes to AFFiNE's Discord
- `component/src/components/affine-other-page-layout/use-nav-config.ts:9-18` "Official website", "Blog", "Contact us" and
  `layout.tsx:41-46` "Download app": bar of the unknown page, web build only

AFFiNE pictures and logos:

- `component/src/components/affine-other-page-layout/layout.tsx:38` triangle logo at the top left, web build only
- `component/src/components/affine-other-page-layout/assets/other-page.light.png` and `other-page.dark.png`: large
  triangle logo on the unknown page (`not-found-page.tsx:117`), also for an unknown tag or collection in the apps

Tessera Atlas, shown as the name of the app:

- `core/src/desktop/pages/index/start-page.tsx:81-86` logo, "Welcome to Tessera Atlas"
- `core/src/utils/channel.ts:38-41` name in About
- `core/src/desktop/dialogs/setting/workspace-setting/storage/gdrive-sync.tsx:131` folder "Tessera Atlas Sync"
- `i18n/src/resources/en.json`: 168, 169 About; 264, 281 Appearance; 284 to 293 tray settings; 305, 308 tray menu; 581
  reload; 671, 684, 688, 690, 696 Import; 1369 "Open Tessera Atlas links" (web only). Lines 5 to 40, 205, 322 to 404,
  573, 575, 802, 1104, 1957, 2062, 2274, 2629 belong to cloud pages that I did not see anywhere.
