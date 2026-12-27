# Android app: native code and phone layout

> **All findings here are fixed** (25 December 2026). IDs in [RESULTS.md](../RESULTS.md): findings 1 to 8 are A1 to A8.

Run of 25 December 2026, branch atlas at afa6e09952. Scripts are in `../android/`. "WebView stand-in" means the web
server at phone size with the one Android behaviour named there put in by the script. Nothing ran on a phone.

## Findings

### 1 · medium · LOGIC · One lost answer from Google ends the sign-in on Android

- Where: packages/frontend/apps/android/src/gdrive/native-fetch.ts:79-86, packages/common/nbstore/src/impls/gdrive/oauth.ts:154-162
- Trigger: Settings, sign in to Google. The code is shown and the browser opens. While you type the code there, one
  poll (every 5 seconds, for minutes) fails: connection reset on a change from Wi-Fi to mobile data, or a timeout.
- User sees: back in Atlas it is signed out with "Could not reach Google: timeout ...". The code just approved is lost.
- Evidence: REPRODUCED with the real `pollDeviceToken` (signin.mts): an error as `native-fetch.ts` throws it ends the
  sign-in after 2 polls; a DNS error goes on and signs in after 4. The poll goes on only for the names
  `DNS_LOOKUP_FAILED` and `TimeoutError`. `native-fetch.ts` names only the DNS case; its own timeouts (10 s, 15 s) come
  before the 30 s limit that makes a `TimeoutError`. That Android reports such failures here was read, not seen.
- Fix: give the last error in native-fetch.ts the name `TimeoutError` when it is not a DNS failure, or let the poll go
  on after every network error until the code expires.

### 2 · medium · LOGIC · "Print" does nothing on Android

- Where: packages/frontend/core/src/components/page-list/operation-menu-items/export.tsx:62-75 (no check for Android),
  blocksuite/affine/shared/src/utils/print-to-pdf.ts:290-307
- Trigger: open a doc, "...", Export, Print. It is the only way to a PDF, unless the experimental PDF export is on.
- User sees: nothing: no dialog, no message, no error.
- Evidence: REPRODUCED with a WebView stand-in (print.mjs) whose `print()` does nothing, as Android's WebView has no
  printing of its own. `printToPdf` waits for `afterprint`, which never comes, so neither the success nor the error
  message appears, and the hidden iframe with a copy of the doc stays in the page (still there after 12 s). No native
  code prints: there is no `PrintManager` in the Android project.
- Fix: hide Print when `BUILD_CONFIG.isAndroid`, or add a small plugin that uses Android's `PrintManager`.

### 3 · medium · LOGIC · "Download" of a file in a table column does nothing on Android

- Where: packages/frontend/core/src/blocksuite/database-block/properties/file/view.tsx:559-585
- Trigger: a table with a column of type file, open the menu of a file, Download.
- User sees: nothing. The file cannot be taken out of the app from there.
- Evidence: READ. It clicks an `<a download>` with a blob address. The WebView ignores that, as the comment at
  blocksuite/affine/shared/src/utils/file/filesys.ts:423 says, and neither Capacitor nor the app sets a
  `DownloadListener`. Attachments, images and exports use the native saver (`getNativeFileSaver`); this place does not.
- Fix: call `downloadBlob(blob, file.name)` from `@blocksuite/affine/shared/utils`.

### 4 · medium · CSS · Clock and battery are unreadable when the colour mode of Atlas differs from the phone's

- Where: packages/frontend/apps/android/src/app.tsx:154-164, App/app/src/main/java/app/affine/pro/MainActivity.kt:222-236,
  App/app/src/main/res/values/styles.xml (`AppTheme.NoActionBar`, DayNight)
- Trigger: the phone is in light mode, Settings > Appearance > Dark in Atlas (or the other way round).
- User sees: a light strip above and below the dark app, with white status bar icons on it. The other way round: dark
  icons on a dark strip.
- Evidence: READ. The Android page has `viewport-fit=auto` (tools/cli/src/rspack-shared/html-plugin.ts:105; `android` is
  not a mobile edition in tools/utils/src/build-config.ts:34), so Capacitor's `SystemBars.java` pads the window itself and
  the strips show the window background. That is `windowBackground` of a DayNight theme, which follows the phone.
  `StatusBar.setStyle` sets only the icon colour, from the theme of Atlas. `AffineTheme.onThemeChanged`, which should
  colour "the native window background" by the comment in app.tsx, only tints a hidden button.
- Fix: in `MainActivity.onThemeChanged` set `window.decorView` to the background colour of the theme (and the icon colour
  of the navigation bar). Capacitor sets it back on a configuration change, so do it again there.

### 5 · low · LOGIC · Back does not close the panel on the right

- Where: packages/frontend/apps/android/src/back-button.ts:73-88 and 99-118
- Trigger: on a phone open a doc, tap the button at the top right. The panel covers all but 40 px of the doc. Back.
- User sees: the page before, or the app goes away. The panel stays open for the next doc.
- Evidence: REPRODUCED at 360 px with the same steps as the handler (menus.mjs, "journal-right"): the answer is
  "minimize the app" while the panel is open. `closeFloatingSidebar` knows only the left sidebar.
- Fix: before `routerCanGoBack`, on a narrow window, click `[data-testid="right-sidebar-close"]` when it is visible.

### 6 · low · LOGIC · "Open in new tab" restarts Atlas on Android

- Where: packages/frontend/core/src/modules/workbench/services/workbench-new-tab-handler.ts:15-20
- Trigger: "..." of a doc, canvas, tag or collection, Open in new tab. Also "new canvas" in the Canvases tab of a doc
  (desktop/pages/workspace/detail-page/tabs/canvases.tsx:85).
- User sees: the whole app loads again, in the same window. There is no second tab. A transfer to Drive starts again.
- Evidence: REPRODUCED with a WebView stand-in (nav.mjs): the page was loaded anew. The WebView has no support for
  several windows (`setSupportMultipleWindows` is not set in Capacitor's Bridge.java or the app), so `window.open` loads
  in the same view, and `launchIntent` keeps addresses of the app inside.
- Fix: on Android bind a handler that opens the address in the running app, and hide the menu item.

### 7 · low · CSS · The Export menu of a doc leaves the left edge of a phone

- Where: packages/frontend/core/src/components/page-list/operation-menu-items/export.tsx:165-177 (`MenuSub`)
- Trigger: a doc on a phone, "...", Export.
- User sees: all icons are cut off, and the text starts right at the edge of the screen.
- Evidence: REPRODUCED (exp.mjs): the menu is 186 px wide and starts at -40 px (360 px wide), -28 px (390 and 412 px).
  Picture: android/d-export-360.png. The known "Move to folder" menu has the same fault but is another menu.
- Fix: give the submenu a collision padding and let it overlap its parent when there is no room at its side.

### 8 · low · CSS · With larger system text the "Tags" link in the header of All docs disappears

- Where: packages/frontend/core/src/components/explorer/header/navigation.css.ts (`container`: Docs, Collections, Tags)
- Trigger: 360 px wide phone, Android's font size 115 % or 130 %, All docs.
- User sees: at 115 % "Tags" is cut in the middle, at 130 % it is gone, and the row does not look scrollable.
- Evidence: REPRODUCED (nav.mjs) with every font size multiplied, which is what the WebView does with the system font
  size: visible up to 196 px, "Tags" at 182 to 217 px (115 %) and 198 to 237 px (130 %). Tags stay in the sidebar.
- Fix: below 400 px move the display button into the next row, or let the three links shrink.

## Checked and found sound

- Reminders (read): exact alarm taken away and given back, reboot, app update, clock and time zone change, two at the
  same minute (own codes), Done or Snooze pressed twice, a todo deleted while its notification shows, missing melody
  (falls back to the chime), notification permission refused, app stopped and opened again.
- Focus timer (read): restart by Android, refused foreground start, break after a reboot, volume keys, own sound missing.
- Updater (read): cut-off or changed download, wrong signature, redirects, installed old files, permission page once.
- Google token (read): lost Keystore key, install ID outside backups. Page process ended by Android: opens again.
- Back closed or kept as it should: settings, habit form, todo form, More sheet, new collection, doc info, delete
  dialog, rename in the sidebar, workspace sidebar.
- No cut-off control at 360 px: start page, all docs, todos, habits, journals, canvas, trash, tags, collections, all nine
  settings pages, Android permission panel, sidebar, switcher, quick search. Forms in a 400 px high window (keyboard)
  scroll to their buttons. Font 130 %: nothing else than 8.
- Looked like bugs, are not: the focus pill over the bottom bar (only with insets that the Android page never has).

## Not reached

- Everything on a real phone or emulator, so also: keyboard toolbar of the editor, IME bridge, camera, file picker,
  floating bubble, real sound. Toolbars of the canvas beyond the first page. Tablets. In landscape (740 x 360) only the
  main pages: "New canvas" on the empty Canvas page is below the edge there, but the header has the same button.
- Dark theme on the phone screens: the shared Chrome switched my dark pages to light while other hunters connected.
- Changing the font size in Android restarts the activity (`fontScale` is not in `configChanges`): not judged.

## Old names seen

Paths from packages/frontend/. Names in code or comments only are left out.

- apps/android/App/app/src/main/res/values/strings.xml:3-4 (app name), apps/android/capacitor.config.ts:19
- apps/android/App/app/src/main/java/app/affine/pro/focus/TesseraFocusService.java:412, TesseraAlarmReceiver.java:60
  (notification "Tessera Atlas — Overtime (OT)"), FocusBubbleController.java:120 (read aloud by TalkBack)
- apps/android/App/app/src/main/java/app/affine/pro/plugin/AtlasUpdatePlugin.kt:194
- core/src/modules/atlas-update/index.ts:112, 126, 142
- tessera-module/src/components/AndroidPermissionSettings.tsx:123
- i18n/src/resources/en.json:157, 162, 168, 169, 264, 281 (settings, about)
- core/src/desktop/dialogs/setting/general-setting/about/index.tsx ("Tessera Atlas Canary", "Built on AFFiNE", the last
  one is the licence notice)
