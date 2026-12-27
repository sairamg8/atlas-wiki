> **Checked on 24 December 2026.** All tests were run a second time and the code behind every finding was read. IDs in RESULTS.md: findings 1 to 10 are F1 to F10.

# Bug hunt 2026-12-24: focus (Todos screen without the todo list)

Code at `bb2971a574`. Paths are under `packages/frontend/`. Specs are in `focus/`; run them with
`t.sh focus`. Last run: 18 tests, 8 passed (all of them controls), 10 failed (all named `BUG:`).

"Tab" below means an app tab or window. Each one runs its own `TodosProvider`, on every page.

## 1. HIGH: Leaving a second tab undoes the last edits once the todos pass about 5 MB

- **Where:** `tessera-module/src/hooks/useNativeFlushBridge.ts:78` (`flushNow`), with
  `tessera-module/src/services/clientStorageSnapshot.ts:104` (`saveSnapshot`)
- **Trigger:**
  1. Attach three photos of about 1.4 MB. Each stays inline in the snapshot (limit 1.5 MB), so the
     snapshot no longer fits in localStorage (about 5 million characters).
  2. Have two tabs open. Edit a todo in tab A.
  3. Go to tab B, change nothing, and leave it or quit the app.
- **User sees:** After the next start the edit from tab A is gone, including the new photo.
- **Cause:** The localStorage write in A fails, so B gets no `storage` event and keeps its old copy.
  The IndexedDB write in A works. B then writes its old copy over it on blur, hide or unload, although
  nothing changed in B.
- **Limits:** Edits that Google Drive already has come back with the next sync. Without Drive, or
  before the upload, they are lost. If tab A is saved again after B, the edit also survives.
- **Evidence:** REPRODUCED, `twotabs.spec.ts`, "over 5M characters, leaving tab B does not undo the edit
  of tab A": expected title `Renamed in A` after B is left and after a restart, received `Task A`. The
  control with a small snapshot passes. The localStorage in the spec is a stand-in with the browser's
  limit and `storage` events; the app code and IndexedDB writes are real.
- **Not T7:** T7 is one tab merging an old localStorage copy at start. Here a second tab overwrites
  IndexedDB.
- **Fix:** Flush only values this tab changed since its last save or load. Also tell other tabs about a
  save that localStorage refused, for example with a BroadcastChannel, so they reload from IndexedDB.

## 2. MEDIUM: A large custom completion tone is lost when another tab is left

- **Where:** `tessera-module/src/hooks/useNativeFlushBridge.ts:80`, with
  `tessera-module/src/services/clientStoragePrefs.ts` (`savePreferences`)
- **Trigger:** With storage already partly full (two photos inline), upload a tone of about 1.4 MB in
  Settings > Todos while a second tab is open. Then leave the second tab or quit.
- **User sees:** The tone is back to the old one after a restart. Other Todos settings saved in the same
  state are lost too.
- **Cause:** Same as finding 1, for settings. The second tab also stamps its old settings as newer.
- **Evidence:** REPRODUCED, `twotabs.spec.ts`, "a 1.4 MB custom tone survives leaving another tab":
  expected `kept: 'my.mp3'`, received `kept: ''`. The control with a small tone passes.
- **Fix:** The fix of finding 1 covers it, if it includes settings.

## 3. MEDIUM: Focus minutes are counted on the day you click Complete, not the day you focused

- **Where:** `tessera-core/src/analyticsBase.ts:83` (`getSessionDaySlices`, fallback at :86 and :122),
  with `tessera-core/src/focusSessionFinalize.ts:50` (`endTime: nowTs`) and
  `tessera-core/src/focusSession.ts:141` (time up sets `lastPauseAt: null`)
- **Trigger, either one:**
  - A 25 minute focus runs from 22:00 to 22:25. Click Complete the next morning at 9:00.
  - Pause a focus by hand at 22:20 and complete it the next morning.
- **User sees:** Case one: the heatmap and "Today" show 5 minutes on the 21st and 20 on the 22nd. Case
  two: all 20 minutes are on the 22nd and none on the 21st. Daily totals and the streak are wrong.
- **Cause:** The wait after time up is not stored as a pause, so the minutes are spread over the whole
  night. When all minutes fall on one day, the code uses the end day instead of that day.
- **Evidence:** REPRODUCED, `session.spec.ts`, three failing tests: expected
  `[{2026-12-21, 25}]`, received `[{2026-12-21, 5}, {2026-12-22, 20}]`; expected `2026-12-21` for the
  paused case, received `2026-12-22`. Controls pass: completed at once, and a focus that really runs over
  midnight.
- **Fix:** Record the time up moment as the start of a pause, or end the session there. In
  `getSessionDaySlices`, return the single day found in `msByDay` instead of the end day.

## 4. LOW: Complete on a running focus plays no completion tone

- **Where:** `tessera-module/src/hooks/useFocusTicker.ts:98-103`, with
  `tessera-module/src/hooks/focusStopActions.ts:86-88` and `services/audio.ts:119`
- **Trigger:** Start a focus and choose Complete before time is up.
- **User sees:** No tone; it is cut off as it starts.
- **Cause:** `handleCompleteFocus` starts the tone and clears the focus. The effect "Silence alarm
  whenever focus is cleared" then calls `stopCompletionAlarm()`, which also stops this tone.
- **Evidence:** REPRODUCED, `screen.spec.ts`, "Complete on a running focus lets the completion tone
  play": expected 0 cut voices, received 4 of the tone's voices cut. Only the audio device is fake. The
  control (the tone on its own) passes.
- **Fix:** Let that effect stop only the alarm, not the preview and completion voices.

## 5. LOW: "Auto-start next task when completing focus" is ignored by Complete in the focus bar

- **Where:** `tessera-module/src/components/AppStage.tsx:179`, `components/TodosScreen.tsx:162`;
  the auto-start is only in `hooks/useTodosLifecycle.ts:154` (`completeFocusTask`)
- **Trigger:** Turn the setting on, start a focus, then choose Complete in the focus bar.
- **User sees:** No next task starts. It does start from the time-up dialog.
- **Cause:** The dialog gets `completeFocusTask`. The bar and its sheet get `handleCompleteFocus`.
- **Evidence:** REPRODUCED at handler level, `screen.spec.ts`, "Complete in the focus bar starts the next
  task": expected `'b'`, received `null`. The control with the dialog's handler passes. The spec calls the
  handler the bar receives; it does not click the bar.
- **Fix:** Pass `completeFocusTask` to the focus bar, or reword the setting if this is intended.

## 6. LOW: Resume from the sidebar leaves the todo "On Hold" while its timer runs

- **Where:** `tessera-module/src/services/focusRemote.ts:72` (`toggleFocusFromShell`)
- **Trigger:** Put the focused todo On Hold (this pauses it). Open a wiki page so Todos is closed. Press
  Resume in the sidebar.
- **User sees:** The timer runs, but the todo is still listed as On Hold.
- **Evidence:** REPRODUCED, `screen.spec.ts`, "resume from the sidebar with Todos closed sets In
  Progress": expected `[true, 'inprogress']`, received `[true, 'on_hold']`. The control, the same button
  with Todos open, passes.
- **Fix:** Do the resume in `TodosProvider`, which is always mounted, with the status change that
  `handleStartFocus` makes.

## 7. LOW: A break ended in one Todos tab keeps running in another and comes back

- **Where:** `tessera-module/src/hooks/useBreakTimer.ts:44-55` (saves, never listens) and `:83-93`
- **Trigger:** Start a break, open Todos in a second tab, then end the break in the first tab.
- **User sees:** The second tab still counts down and will ring. It also saves the break again each
  second, so the ended break returns when Todos is opened again. Pause has the same problem.
- **Evidence:** REPRODUCED, `screen.spec.ts`, "a break ended in one tab ends in the other Todos tab":
  expected `{ stored: null, other: null }`, received a running break in both. The one-tab control passes.
- **Also, READ only:** A tab without a break calls `syncDesktopBreakAlarm(null)` when it mounts or when
  the tone or volume changes. The main process has one break alarm, so this can cancel the alarm of the
  tab that has the break.
- **Fix:** Listen for `storage` on the break key, and cancel the desktop alarm only from a tab that set it.

## 8. LOW: The sidebar shows "Focus" or an old name instead of the todo's name

- **Where:** `tessera-module/src/services/focusRemote.ts:59-65` (`focusItemTitle`) and
  `core/src/components/root-app-sidebar/todos-focus-timer.tsx:51-53` (`useFocusTitle`)
- **Trigger, either one:**
  - Open Todos once and leave it. Then a todo made on the phone, with a running focus, syncs in.
  - Rename the focused todo.
- **User sees:** "Focus" in the first case, the old name in the second.
- **Cause:** Todos leaves its last state on the bus after it closes, and that state is preferred over the
  stored todos. The title is read again only when the focused todo changes.
- **Evidence:** First case REPRODUCED, `screen.spec.ts`, "after leaving Todos, the sidebar finds a todo
  that arrived later": expected `'Second'`, received `null`. The rename case is READ:
  `setTitle(itemId ? focusItemTitle(itemId) : null); }, [itemId]);`
- **Fix:** Clear the bus state when Todos closes, and read the title on every refresh of the timer.

## 9. LOW: Todos cannot be backed up or restored, although messages tell the user to

- **Where:** `atlas-shared/src/bus.ts:56-60`; messages in `tessera-module/src/hooks/useAppPersistence.ts:105`
  and `hooks/useAppExternalSignals.ts:15`
- **Trigger:** Look for a Todos export, for example after a failed save.
- **User sees:** "export a JSON backup!", but no screen has such a button. The Android More entry also
  promises "Alerts, media, backup" (`components/AndroidBottomNav.tsx:62`).
- **Evidence:** READ. `exportTesseraBackup`, `restoreTessera` and `resetTessera` are defined and
  registered, but a search of `core/src`, `apps`, `tessera-module/src` and `atlas-shared/src` finds no
  caller. `TodosBackupExport.tsx` says it serves "Global Settings > Backup", which does not exist.
- **Fix:** Add Export and Import to Settings > Todos, or change the messages.

## 10. LOW: The setting "Table Rows Per Page" does nothing

- **Where:** `tessera-module/src/components/WorkflowLayoutSettings.tsx:269-283`
- **Trigger:** Change it in Settings > Todos.
- **User sees:** No change anywhere.
- **Evidence:** READ. `tablePageSize` appears only in its type, its default and this control. The table
  view is gone: `clientStoragePrefs.ts:118` always sets `tasksMode = 'todos'`.
- **Fix:** Remove the control.

## Checked and found sound

Tested here:

- Time up dialog with auto-start; sidebar pause and resume with Todos open; one-tab break; a focus that
  runs over midnight; two tabs with small data.

Read, no bug found:

- Focus: start, pause, extend, overtime, undo after Complete, restart and crash restore, switch between
  todos, merge of a focus from two devices, the desktop main-process timer.
- Sounds: tone choice, volume, preview, custom tone upload, alarm loop and its end.
- Whiteboards: merge by element. A remote change that arrives while a stroke is unsaved is overwritten
  locally, but the next Drive merge brings it back, so it is not reported.
- Attachment preview and its fallbacks; attaching files and the 25 MB limit.
- Restore code (`useSnapshotRestore`, `buildImportedSnapshot`), which no screen can reach (finding 9).
- Settings load and save in one tab; the choice between the localStorage and IndexedDB copies.
- Conflict overlay: the Drive policy seems to be always `auto`, so it should not open.

## Not reached

- Real sound, real Electron windows, a real browser quota, Android devices and Google sign-in.
- Whiteboard with the real Excalidraw component; Desk drag and zoom beyond reading the camera code.
- Several open Todos tabs each ring at time up, and the silence button seems to stop only its own tab.
  Read only, not checked further.
- Android permission screens, `googleOAuth*.ts`, and the remaining `atlas-shared` helpers.
- The Drive sync code was read only where it touches focus, whiteboards and conflicts.
