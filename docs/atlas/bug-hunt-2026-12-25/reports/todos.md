# Todos and the focus timer

> **All findings here are fixed** (25 December 2026). IDs in [RESULTS.md](../RESULTS.md): findings 1 to 12 are T1 to T12.

Scripts and pictures: `.atlas-sync/resume/bug-hunt-2026-12-25/todos/`. Paths below are relative to `packages/frontend/tessera-module/src/` unless they start with another package. All widths are CSS pixels. "Reproduced" means in the web dev build in headless Chrome.

## Findings

### 1 · high · LOGIC · Links chosen in a new todo are not saved

- **Where:** `components/zenCommitSave.ts:130-132` calls `onCreateTether(saved.id, …)` in the same tick as the save. `hooks/useTetherActions.ts:29-35` then looks for the new todo in `snapshotRef.current.items`, which is only refreshed by the next render (`hooks/useAppState.ts:138`). It finds nothing and returns without a message.
- **Trigger:** Create todo, open Details, "+ Connect card…", pick one todo. The row says "Linked on Save". Press "Create & Save".
- **User sees:** The todo is created without the link. No label question, no message. With two links chosen, the first is lost and only the second one is asked for and saved.
- **Evidence:** REPRODUCED. `r8b-link1.mjs`: one link pending, no dialog, 0 tethers stored, editor shows "0 links". `r8-links.mjs`: two pending, one dialog, 1 tether stored.
- **Fix:** Let the snapshot reach the ref before the links are made, for example wait for one render before the loop, or hand the saved item to `handleCreateTether` instead of looking it up.

### 2 · medium · CSS · The top bar of Todos overlaps itself in a normal window

- **Where:** `styles/app/responsive/desktop-chrome.css:2-39`. The one-row layout starts at `min-width: 1100px` of the window, does not wrap, and does not know that the sidebar or a split view takes room away. `.workspace-tabs-row` may shrink to 0 while its content keeps its width.
- **Trigger:** Window 1100 to about 1320 px wide with the sidebar open (248 px). Also a wider window with a split view.
- **User sees:** At 1280 px the workspace button lies over "Single WIP" by 44 px and hides half of its label. At 1200 px by 124 px, so the button is fully covered. With "Linking" on and the Constellation view open at 1280 px, the "Tasks" tab is covered for 90 % and "Desk" for 68 %, so the way back to the list is nearly gone. In a view 596 px wide (half of a 1440 px window) "Tasks" is hidden, and "Settings" and the hide button are outside the view.
- **Evidence:** REPRODUCED. `chrome.mjs` (boxes for 11 widths, sidebar open and closed: no overlap with it closed), `r10-tabs.mjs` (reachable part of each tab), `first.png`, `narrow.png`. The split view itself needs the desktop app, so `narrow.mjs` gives the view the width that a split leaves.
- **Fix:** Make `.app-root` a size container and use `@container` with the width the row needs (about 1100 px without Desk) instead of the window width, so it falls back to the two-row layout.

### 3 · medium · LOGIC · Typing a new due date in the editor switches the repeat off without a word

- **Where:** `components/ZenDueDateRow.tsx:74-78` treats every empty value as "date cleared", and lines 37-42 then drop `repeat` and `repeatDay`. A date input also reports an empty value while the typed date does not exist yet.
- **Trigger:** A todo due 31 January that repeats monthly. Open it, click the date, type month 02 (31 February does not exist), then day 15. Also the Delete or Backspace key on one part of the date (read, not tried).
- **User sees:** The date ends as 15 February, but the repeat jumped to "Does not repeat". After saving, the todo comes only once more. The same step also forgets `carriedFromDate`.
- **Evidence:** REPRODUCED. `r2-dates.mjs`: "Monthly on day 31", after month 02 value "" and "Does not repeat", saved `{"dueDate":"2027-02-15","repeat":null}`.
- **Fix:** On an empty value only keep the draft text, as quick add does (`hooks/useQuickAddDate.ts:41-45`), and clear the date only through the ✕ button, or on blur when the field is really empty (`validity.badInput` is false).

### 4 · medium · LOGIC · "Cancel" for the auto-started next task is gone after 4 of 10 seconds

- **Where:** `hooks/useAutoStartNext.ts:75-81` shows the message without `durationMs`. `hooks/useAppState.ts:166` then uses 4 seconds. The task starts after `autoStartNextDelaySec`, 10 by default.
- **Trigger:** Switch on "Auto-start next task", complete a focus.
- **User sees:** "Next: … starting in 10s · Cancel" disappears after 4 seconds, and 6 seconds later the next task starts anyway. The message also replaces "Completed … · Undo" at once, so with this setting a completion by mistake cannot be undone from the message.
- **Evidence:** REPRODUCED. `r1-autostart.mjs`: message from 0.0 to 4.0 s, focus on the next todo at 10.1 s, the Undo message never visible.
- **Fix:** Pass `durationMs: delaySec * 1000`. For Undo: let Cancel also be offered with it, or show the message of the next task after the first one.

### 5 · medium · LOGIC · Clearing the due date leaves a time and a bell that never rings

- **Where:** `components/ZenDueDateRow.tsx:37-42` clears date and repeat but not `dueTime`, `alertBeforeMin` and `alertEveryMin`. Without a date no alert is made (`services/taskReminders.ts:97`, `services/defaultReminder.ts:9`). `components/TodoRow.tsx:117-128` still shows the bell.
- **Trigger:** Todo with 09:00 and an alert 10 minutes before. Open it, press ✕ next to the date, save.
- **User sees:** The row still says "09:00 · 🔔 10m" and the editor still shows the alert as set, but no reminder comes on any device.
- **Evidence:** REPRODUCED for data and row (`r2-dates.mjs`, last lines), READ for the missing reminder.
- **Fix:** Clear the time and the alert together with the date. The time row already does the opposite step: a time without a date sets today.

### 6 · low · LOGIC · The number of open todos in the header leaves out todos without a date

- **Where:** `hooks/useTodosData.ts:22-24` counts `dueDate === todayIso`. The list files a todo without a date under the day it was created (`services/todoDateGroups.ts:58-64`).
- **Trigger:** Clear the date of a todo that was made today.
- **User sees:** Header "1 open", group Today "2".
- **Evidence:** REPRODUCED. `r2-dates.mjs`; `first.png` shows "4 open" above "5/6".
- **Fix:** Count with `todoDayKey(it) === todayIso`.

### 7 · low · LOGIC · Midnight changes the date and the repeat of a todo that is being typed

- **Where:** `hooks/useQuickAddDate.ts:20`: `useEffect(() => use(todayIso), [todayIso])` resets the date even when the user picked a later one.
- **Trigger:** At 23:58 type a title in quick add, pick Wednesday 30 December, repeat "Every Wednesday". Press Add after midnight, or on the next morning when the window was left open.
- **User sees:** The date is now today and the repeat says "Every Saturday". The title is still there, so the change is easy to miss.
- **Evidence:** REPRODUCED with a moved clock. `r11-midnight.mjs`.
- **Fix:** On a new day replace the date only when it was the old today (or is now past).

### 8 · low · LOGIC · Escape on the focus controls also closes the todo editor

- **Where:** `components/FocusBar.tsx:57-64` closes the sheet on Escape without stopping the event. `hooks/useAppShortcuts.ts:161-190` does not know this sheet and goes on to `attemptCloseZen`.
- **Trigger:** Desktop width, focus running, todo editor open. Click the focus bubble, press Escape.
- **User sees:** The controls close and "Discard Unsaved Changes?" opens at the same moment. If nothing was changed, the editor simply closes too.
- **Evidence:** REPRODUCED with changed text (`r4-esc.mjs`), READ for the unchanged editor.
- **Fix:** Listen in the capture phase and call `stopPropagation()`, as `hooks/useAndroidUi.ts:108-126` does for the phone sheets.

### 9 · low · LOGIC · With two Todos tabs open, the end of a break sounds in both

- **Where:** `hooks/useBreakTimer.ts:215`. Only the focus alarm goes through `ringInOneTab` (`hooks/useFocusTicker.ts:165`). Reminders have the same gap: `hooks/useTaskDueAlerts.ts:151`, where the list of alerts already shown is read from storage only once (lines 120-122).
- **Trigger:** Todos open in two tabs, a break runs out.
- **User sees:** The tone plays twice at almost the same time. The same defect was fixed for the focus alarm in `d71a0dc548`.
- **Evidence:** REPRODUCED for the break (`r12-twotabs.mjs`: 4 sound starts in each tab), READ for reminders.
- **Fix:** Use the same lock for these two tones.

### 10 · low · CSS · "+ Connect card…" runs out of the editor

- **Where:** `components/ZenTethersSection.tsx:61-75`: a native `select.select-pill` without a width limit takes the width of its longest option, which is the title of a todo. `styles/app/workspace.css:169` sets no `max-width`.
- **Trigger:** Any todo with a long title exists. Open another todo, open Details.
- **User sees:** The list box is cut at the edge of the editor: no right border and no arrow. The heading "SYNAPSE TETHERS" is pressed into two lines. With a title of 140 letters it is 524 px too wide at 1024 and 1280 px, and 885 px at 390 px.
- **Evidence:** REPRODUCED. `widths.mjs`, `390l-details.png`.
- **Fix:** `min-width: 0; max-width: 60%` (or `flex: 0 1 auto` with `min-width: 0`) on this select.

### 11 · low · CSS · "Show Controls (H)" covers "Create todo" and the search button

- **Where:** `styles/app/views.css:210-216`: the button is absolute at the top right with z-index 75, where the header card of Todos has its own buttons. No space is reserved for `.has-hidden-controls` on the desktop.
- **Trigger:** Press H outside a text field, or the eye button in the top bar.
- **User sees:** The pill lies over the upper half of "Create todo" and over part of the search button, until the controls are shown again. It stays so after a restart, because the setting is saved.
- **Evidence:** REPRODUCED. `r4-esc.mjs`, `h-key.png` (1280 px).
- **Fix:** Add top padding to `.stage-main` when the controls are hidden, or put the pill at the bottom left.

### 12 · low · CSS · Hints in the text fields are almost invisible

- **Where:** The single-line fields of Todos have no placeholder colour of their own, so they get the pale one of the host. The multi-line fields keep the browser's grey, so both kinds stand next to each other.
- **Trigger:** Look at "Add a todo for today…", "Add a subtask and press Enter", "Tags, separated by commas" or "Add tag…".
- **User sees:** Contrast 1.72 : 1 in dark (`rgb(62,62,63)` on `rgb(20,20,20)`) and 1.83 : 1 in light. "Describe the task…" next to it has 4.0 and 4.6. In dark the main add field looks empty.
- **Evidence:** REPRODUCED. `r6.mjs` prints the colours, `narrow.png` and `narrow-editor.png` show it.
- **Fix:** One rule in `base.css`: `input::placeholder, textarea::placeholder { color: var(--text-muted); opacity: 1 }`.

## Checked and found sound

- **Legacy CSS leaking out:** the build scopes it to `.atlas-scope-tessera`. Body, buttons, inputs and ten common class names have the same computed style before and after a visit to Todos (`leak.mjs`).
- **Todo list** at 1280, 1024 and 390 px with 140 letters without a space, Telugu and Arabic titles: nothing cut except by the intended two-line limit.
- **Menus in the editor** (workspace, status, vitality, priority, duration, alert, repeat, ring again) at 1280 x 800, 1280 x 420 and 390 x 700: all options reachable; the long ones scroll. Escape closes only the menu.
- **Focus complete dialog** in dark at 1280 x 800, 768 x 500, 390 x 844, 390 x 420, 844 x 390 and 320 x 568: inside the window, scrolls when short, long task names are shortened.
- **Message box and focus bubble** do not overlap at 1280 px. The message stays above the bottom bar at 390 px.
- **Todos settings** at 390 px dark and 1024 px light, all three sections: no overflow.
- **Read, no fault found:** repeat dates (monthly on day 31, leap years, weekdays), the next dates on desktop and Android with a lead time that crosses midnight, carry-over and its merge, undo of a completion with its focus time, double press on Add, files that are still being read on Save, extend and overtime, break pause and restore.

## Not reached

- Split view in the real desktop app, the todo editor with real attachments, the custom tone upload, a full storage, the conflict dialog.
- 768 px in the wide sweep: the sidebar floats over the page at that width and blocked the script. `chrome.mjs` covers the top bar there.
- Deleting a todo is final for the user: there is no trash or undo for todos in the interface. That is a missing feature, not reported as a bug.
- The JSON export of todos has no button: nothing calls `atlasBus.exportTesseraBackup` (`packages/frontend/atlas-shared/src/bus.ts:231`), so neither it nor its import could be tried. A comment in `components/TodosBackupExport.tsx:15-19` still names Global Settings › Backup.

## Old names seen

Users can read these:

- `services/webNotifications.ts:14`: window title "Tessera Atlas" while Todos is open, also behind the running clock (seen in the browser).
- `hooks/useFocusTicker.ts:177, 197, 199`: notifications "Focus Target Reached — Tessera Atlas", "Tessera Atlas — Overtime", "Tessera Atlas — Overtime (OT)".
- `hooks/useBreakTimer.ts:220, 223`: notification "Tessera Atlas — Break Complete".
- `hooks/useTaskDueAlerts.ts:160`: notification "Tessera: TES-12".
- `components/MediaStorageSettings.tsx:125` (seen in the settings) and `components/AttachmentPreviewBody.tsx:137`: "Tessera Flow".
- `components/SyncOverlays.tsx:118`: "~/.config/tessera-atlas/google_oauth.json".
- `components/TodosHeader.tsx:101`: "TES key" in the search field, and the key `TES-n` on every todo (`hooks/useItemCreation.ts:125`, `hooks/useZenDraftActions.ts:205`). Existing keys are user data.
- File names: `components/TodosBackupExport.tsx:17` "tessera-flow-backup-….json", `hooks/useNativeFlushBridge.ts:88` "tessera-atlas-action-autobackup.json", folder "TesseraMedia" in `packages/frontend/tessera-core/src/typesCore.ts:127`. Renaming the folder needs a move of the files in it.
- `packages/frontend/tessera-core/src/seedItems.ts:35, 121`: "Tessera Flow Design System", "FlexPomo Principles" in sample todos (not seen in a new workspace).
- `components/SettingsView.tsx:109`: "Configure FlexPomo tones…", only when the page is not embedded, which no screen does now.
- `hooks/useFocusPlatform.ts:213-225`: tray texts "Tessera Atlas — …". They go only to the old Tauri shell, not to today's desktop app.
- Outside this feature, seen on the way: the window title of other pages ends in "· AFFiNE" ("All docs · AFFiNE").
