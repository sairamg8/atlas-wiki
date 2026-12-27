# Desktop app (Electron, Linux)

> **All findings here are fixed** (25 December 2026). IDs in [RESULTS.md](../RESULTS.md): findings 1 to 12 are E1 to E12.

Scripts are in `desktop/`. They run the real source files of the main process with small stand-ins for `electron`
(`hooks.mjs`, `*-stub.mjs`): `node --no-warnings --experimental-transform-types --import ./register.mjs <script>`.
No installed app, build or profile was touched. MAIN = `packages/frontend/apps/electron/src/main`.

## Findings

### 1 · medium · LOGIC · A keyring that does not open at start signs Google Drive out without a word, and Drive stays off until Atlas is restarted

- **Where:** MAIN`/gdrive/store.ts:70-89` (a failed `decryptString` returns `null`, the same as "no account"),
  MAIN`/gdrive/index.ts:52-74` (`initGDriveAccount` turns that into `signed-out` without an error and runs once per start).
- **Trigger:** Be signed in to Google Drive. Start Atlas while the keyring is locked, and cancel its password dialog,
  or start it before the keyring service is up. Open the keyring afterwards.
- **User sees:** Settings says "Sign in to sync workspaces through your Google Drive". No error. All sync is off
  (`useStopSyncOnSignOut` also switches it off for every workspace) although the account is still saved.
- **Evidence:** REPRODUCED for the main process, `keyring.mjs`: status `{"state":"signed-out"}` with the token still in
  the file. After the keyring answers again, `getAccessToken()` gives a token, but the status stays `signed-out`.
  "Sign in" and then "Cancel" makes it `signed-in`, only because Cancel reads the file again. Not tested with a real
  keyring: whether Chromium asks it again in the same run was not checked.
- **Fix:** let `loadAccount` report "cannot decrypt" apart from "no account", show that text as `error`, and read the
  account again when the window gets the focus or every minute while it is in this state.

### 2 · medium · LOGIC · A settings file that cannot be read is replaced by an empty one at once

- **Where:** MAIN`/shared-storage/json-file.ts:20-36` (error is only logged, `data` stays `{}`); the first
  write comes from MAIN`/cleanup.ts:47-50` at every start.
- **Trigger:** `global-state.json` is damaged or not readable (disk error, file owned by root after one start with sudo).
- **User sees:** All settings, tabs, tray choices and the account of each workspace are gone, and so are workspace
  deletions that wait for Drive (those workspaces come back). Nothing is left to repair, there is no copy.
- **Evidence:** REPRODUCED, `settings-broken.mjs`: a file cut off near its end holds only
  `{"media:playback-state": null}` one second after the start; the same with a file without read permission. A file with
  the content `null` makes every `get()` throw, so the app cannot start.
- **Fix:** when reading fails with anything but ENOENT, rename the file to `global-state.json.broken-<time>` before the
  first write, and take only a plain object as valid content.

### 3 · medium · LOGIC · "Close other tabs" leaves the closed page on the screen, and the closed tabs keep running until Atlas is restarted

- **Where:** MAIN`/windows-manager/context-menu.ts:80-96`. It only changes the list of tabs (`patchTabViewsMeta`). It does
  not call `showTab` or `disposeTabView`, as `closeTab` in `tab-views.ts:355-413` does. AFFiNE code, not changed here.
- **Trigger:** Three tabs, the first one is on screen. Right-click the second one, "Close other tabs".
- **User sees:** The bar shows only the second tab, marked as active, but the page below is still the first, "closed" one.
  Typing goes into that note. A click on the tab repairs the picture. The closed pages stay loaded, invisible, with
  their sync and timers, and use memory. "Undo close tab" does not bring them back.
- **Evidence:** REPRODUCED with the real `tab-views.ts` and `context-menu.ts`, `tab-menu.mjs`:
  `Close other tabs on B | tab bar B | active B | on top A | pages alive A,B,C`, also 3.5 s later.
- **Fix:** in the menu entry, `showTab(tabId)` first, then `closeTab(id)` for every other tab that is not pinned.

### 4 · medium · LOGIC · One failed update check waits six hours, and the check does not use the system's network settings

- **Where:** `packages/frontend/core/src/modules/atlas-update/index.ts:158-159` (one try 15 s after start, then every 6 h),
  MAIN`/atlas-update.ts:139` (Node's own `fetch`; `electron.net` is not used).
- **Trigger:** Start Atlas right after login, before Wi-Fi is connected, and close it within six hours, every day. Or: a
  network that needs a proxy, or where IPv6 does not work.
- **User sees:** No update for a long time. Settings > About only says "fetch failed".
- **Evidence:** READ. There is no listener for `online` and no earlier retry after the `catch`. The Google sign-in had
  the same problem and was moved to `net.fetch` for it: the comment in MAIN`/gdrive/oauth.ts:29-33` says that Node's
  fetch "failed the first sign-in with a bare 'fetch failed'" and that Chromium's uses the proxy and falls back to IPv4.
- **Fix:** after an error try again after a few minutes and on the `online` event; pass a `net.fetch` function to
  `fetchFollowingAllowedRedirects` (check first that `redirect: 'manual'` still returns the `location` header there,
  because Electron can reject such redirects; otherwise follow them with `net.request`), and say "No connection".

### 5 · medium · LOGIC · If the helper process ends, nothing is saved any more and Atlas does not say so

- **Where:** MAIN`/helper-process.ts:80-85` (on `exit` the instance is only forgotten), MAIN`/windows-manager/tab-views.ts:973-977`
  and MAIN`/worker/pool.ts:95-99` (the port is made once, with the old process), MAIN`/windows-manager/main-window.ts:204`
  (`connectMain` runs only when the window is made). Mostly AFFiNE code.
- **Trigger:** The process that owns the databases is ended by the system (out of memory) or by a crash in SQLite code.
- **User sees:** The app looks normal. Notes typed from then on are not written and are gone after a restart.
- **Evidence:** READ, not reproduced. Calls to the helper wait for an answer on a port whose other side is gone, so they
  neither succeed nor fail, and the "cannot save" message (`saveError` in nbstore `frontend/doc.ts`) needs a failure.
  Ctrl+R does not help: the page is connected to the old process, and a new helper gets no connection to the main
  process, which it needs for the path of the databases.
- **Fix:** on an exit that is not a quit, show a dialog "Atlas has to restart" with `app.relaunch(); app.quit()`.

### 6 · low · LOGIC · "Refresh tab" reloads the tab on screen instead of the one that was clicked

- **Where:** MAIN`/windows-manager/context-menu.ts:38-43` with `reloadView` in `tab-views.ts:1210-1215`. AFFiNE code.
- **Trigger:** Right-click a tab in the background, "Refresh tab".
- **User sees:** The open page reloads and loses its scroll position and undo steps; the clicked tab does not reload.
- **Evidence:** REPRODUCED, `tab-menu.mjs`: "Refresh tab" on B loads `assets://./workspace/w/A`.
- **Fix:** `WebContentViewsManager.instance.loadTab(tabId)`.

### 7 · low · LOGIC · A password prompt that nobody answers for 10 minutes becomes "Install failed: 1"

- **Where:** MAIN`/atlas-update-install.ts:13-27` (10 minutes for `pkexec` too) and `:71-76`.
- **Trigger:** An update is found while the user is away from the computer. The prompt opens by itself.
- **User sees:** The prompt is gone, and a red message says "Tessera Atlas x.y.z was not installed. Install failed: 1".
  It is not taken as "not now", so the prompt comes again every six hours.
- **Evidence:** REPRODUCED for the code path, `prompt-timeout.mjs` (300 ms and `sleep` instead of `pkexec`): the result
  is a plain `Error`, not `InstallCancelled`. A process ended by the time limit has no exit code, which becomes 1.
- **Fix:** no time limit for the `pkexec` call, or treat `error.killed` as `InstallCancelled`.

### 8 · low · LOGIC · An older Atlas does not start with the profile of a newer one

- **Where:** MAIN`/shared-state-schema.ts:3-20`, `:32`, read with `parse` in MAIN`/windows-manager/tab-views.ts:58-73`.
- **Trigger:** Go back to an older package after a version that has a new kind of page (as `home` and `habits` were) while
  such a page is open in a tab.
- **User sees:** The app ends with an error at every start until the settings file is repaired by hand.
- **Evidence:** REPRODUCED, `newer-profile.mjs`: with an unknown `iconName` the module `tab-views.ts` throws a `ZodError`
  while it is loaded, before any window exists.
- **Fix:** `iconName: workbenchViewIconNameSchema.optional().catch(undefined)`, and `safeParse` with `{}` as fallback.

### 9 · low · LOGIC · Ctrl+W on the quote screen makes the window vanish, also when there is no tray icon

- **Where:** `packages/frontend/core/src/modules/workbench/services/desktop-state-synchronizer.ts:105` (last `else` of
  `onCloseView`: `handleHideApp`), MAIN`/ui/handlers.ts:104-107` (`hide()` without a look at the tray setting).
- **Trigger:** Turn the tray icon off. One tab: Ctrl+W shows the quote screen, Ctrl+W again.
- **User sees:** The window is gone and nothing in the dock or tray shows that Atlas still runs. Starting it again
  brings the window back.
- **Evidence:** READ.
- **Fix:** on Linux with the tray off, call `minimize()` or the normal `close()` of the window instead of `hide()`.

### 10 · low · LOGIC · A middle click does not close the last tab, although its X does

- **Where:** `packages/frontend/core/src/modules/app-tabs-header/views/app-tabs-header.tsx:120-131` (`handleAuxClick` always
  calls `closeTab`) against `:248-258` (`handleCloseTab` shows the quote screen for the last tab).
- **Trigger:** One tab with a note, click it with the middle button.
- **User sees:** Nothing happens. The X and Ctrl+W show the quote screen.
- **Evidence:** READ. `closeTab` in `tab-views.ts` returns at once when there is only one tab.
- **Fix:** let the middle click run the same function as the X when `canClose` is true.

### 11 · low · CSS · With a closed sidebar, every start and every new tab first shows an open sidebar

- **Where:** `packages/frontend/core/src/modules/app-sidebar/views/index.tsx:324-347` (`ShellAppSidebarFallback`: always
  `style={{ width }}` and `data-open="true"`). AFFiNE code.
- **Trigger:** Close the sidebar, then open a new tab or start Atlas.
- **User sees:** A grey sidebar of 248 px appears while the page loads and jumps away when it is ready.
- **Evidence:** READ. The shell view is on top until the tab is ready (`reorderViews`). The tab bar of the same view does
  read `open$`, so the state is known there.
- **Fix:** return `null` when `open$` is false.

### 12 · low · CSS · Dark theme: the window opens white at every start

- **Where:** MAIN`/windows-manager/main-window.ts:179-200` (no `backgroundColor`), `:213` (`themeSource = 'light'`), and
  `showMainWindow` directly after the window is made, before any page is loaded. AFFiNE code.
- **Trigger:** Dark theme, start Atlas.
- **User sees:** A white window until the first page is drawn. With the theme "System", that first page is light too:
  only the page of the tab, not the loading view, tells the main process the real theme (`theme-sync.ts`).
- **Evidence:** READ. Electron's default window colour is white, and both views are transparent.
- **Fix:** save the last theme in the global state when `handleThemeChange` runs, and use it for `themeSource` and
  `backgroundColor` when the window is made.

## For the rename that is under way

Not findings, but easy to miss: `productName` (scripts/make-env.ts, `readPackageJson` in forge.config.mjs) decides the
profile folder (`app.getPath('userData')`, today `~/.config/TesseraAtlas`) and normally also the name of the key in the
keyring. If it changes without moving the folder, every workspace looks gone and Google Drive is signed out (see 1).
`app.relaunch()` after an update starts the old path of the program, so a package with a new folder or program name does
not start again by itself (`atlas-update.ts`, `installReady`).

## Checked and found sound

- Reading only: quit while saving (`json-file.ts` revisions, `flushSync` runs before the windows go), second start with
  and without a link, single instance, minimize to tray, tray switched on and off, start minimized.
- Focus and break timers and reminders: sleep, clock moved, time zone, repeats, late text, a failed write of the file.
- Updater: signature, checksum, redirects, stall limit, one install for all tabs, refused prompt. The last installer
  (about 134 MB) stays in `updates/` until the next update; no user would see that.
- "AFFiNE updates" panel and prompt: state after a power cut, changed offer, "Not now" in several tabs.
- Export, import and archive of a workspace on a full disk: temporary file, then move; the original is kept.
- Links to other programs and addresses: only http, https and mailto leave the app. A local file outside the profile and the temp folder is refused.
- `mainWindow` destroyed during start, tab closed while it loads, worker window that crashes.

## Not reached

- Nothing was run in a real Electron: no keyring, tray, polkit prompt, notification, sound or real sleep.
- CSS of the tab bar was read, not measured. Very many tabs, 200 % zoom and long Telugu or Arabic titles were not tried.
- Recording windows, macOS and Windows code, flatpak and AppImage.
- `rpm -U` over a running app.

## Old names seen

- MAIN`/tray/index.ts:94` tooltip of the tray icon: "AFFiNE".
- MAIN`/tessera-focus/index.ts:96` title of a notification without a title: "Tessera".
- MAIN`/config.ts` and MAIN`/index.ts:65` folder name "AFFiNE" (only builds of type `internal`).
- MAIN`/helper-process.ts` `serviceName: 'affine-helper'` (seen in a system monitor).
- `packages/frontend/apps/electron/src/helper/dialog/dialog.ts:220` "Load Workspace from a AFFiNE file" (file dialog).
- `packages/frontend/apps/electron/package.json:12` "AFFiNE Desktop App" (comment of the launcher and of the package).
- `packages/frontend/apps/electron/resources/affine.metainfo.xml:4,7,9,11,42,68` name, addresses and text in software centres.
- `packages/frontend/apps/electron/forge.config.mjs:282` address of the AFFiNE project; `:413` only macOS.
- `packages/frontend/core/src/utils/channel.ts:22-27` link names `affine://` although the app registers `tessera-atlas://`
  (`deep-link.ts:17`): "open in the app" of a web page would start AFFiNE. The web build is not published.
- `packages/frontend/core/src/utils/channel.ts:38-41` "Tessera Atlas" (About).
- `packages/frontend/core/src/modules/atlas-update/index.ts:112,126,142` "Tessera Atlas" (messages of the updater).
- `packages/frontend/core/src/desktop/pages/root/affine-update-prompt.tsx:37,39,50` "AFFiNE ...", "Tessera Atlas".
- `packages/frontend/core/src/desktop/dialogs/setting/general-setting/about/upstream.tsx:64,164,166,185` "AFFiNE updates".
  The name of the other project is meant there, as in `about/index.tsx:51` "Built on AFFiNE" (license).
- `packages/frontend/core/src/desktop/dialogs/setting/general-setting/backup/import-workspace.tsx:31` both names.
- `packages/frontend/i18n/src/resources/en.json:168,169,305,308` "Tessera Atlas" (About, tray menu).
- `tools/cli/src/rspack-shared/template.html` page title "Tessera Atlas".
