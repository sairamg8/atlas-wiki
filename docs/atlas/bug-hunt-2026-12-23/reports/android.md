> **Checked on 23 December 2026.** All 17 tests were run a second time: 15 fail for the stated reason, 2 controls pass. The code was read for every finding. Nothing ran on a device. IDs in RESULTS.md: A1 to A14.
>
> **Fixed since:** findings 1 and 3 in `c589a98e2a`, 4 in `3c052b323a`, 5 in `9afbfe7050`, 6 in `d8a28895a6`, 7 in `61cd60819d`.

# Tessera Atlas Android bug hunt: 14 findings (2 high, 5 medium, 7 low)

Check finding 1 first. Pressing "Complete" on the focus notification while the app is in the background is silently lost.

Nothing was run on a device or emulator. REPRODUCED means the real TypeScript hooks ran in vitest against a fake native bridge. TRACED means I read the code only. Everything on the Java/Kotlin side is TRACED.

**Setup**

- minSdk 24, compileSdk and targetSdk 36 (`App/gradle/libs.versions.toml`).
- The specs assert the correct behaviour, so a failing test is the bug: 17 tests, 15 fail, 2 controls pass.
- Run them with: `node_modules/.bin/vitest run --config .atlas-sync/resume/bug-hunt-2026-12-23/android/vitest.config.ts --maxWorkers=2`
- The specs and the last output (`repro.log`) are in SPECS.
- `git status` is clean at 5ca3998270.

**Path prefixes**

- REPO = `<repo>`
- SPECS = `REPO/.atlas-sync/resume/bug-hunt-2026-12-23/android`
- JAVA = `REPO/packages/frontend/apps/android/App/app/src/main/java/app/affine/pro`
- TM = `REPO/packages/frontend/tessera-module/src`

## High

### 1. "Complete" pressed on the focus notification in the background is lost

- **Where:** `TM/hooks/useTodosPlatform.ts:130-146`. `shouldComplete` is set inside the `setActiveFocus(updater)` callback but read on the next line. React runs an updater immediately only when the component has no earlier update pending. The timer updates that state every second, so the updater runs later and the check sees `false`. The queue has already been emptied by then.
- **Trigger:** Start a focus, leave the app, press Complete on the notification, reopen the app with Todos mounted.
- **User sees:** The notification disappears, because `JAVA/focus/TesseraFocusService.java:417-431` clears the native timer. On return the todo is still in progress and the timer still runs.
- **Evidence:** REPRODUCED, `SPECS/complete-lost.spec.ts`, using real React scheduling without `act`: `TICKS 1 { completeCalls: 0, actionsLeftInQueue: 0, focusStillRunning: true }`. The result is the same after 2, 3 and 10 ticks. The control with no tick passes.
- **Fix:** Run `replayPendingNativeFocusActions(activeFocusRef.current, ...)` outside the updater, then set the state and act on `completeRequested`.
- **This fix exposes a second bug, so fix both together.** `TM/hooks/nativeFocusReconcile.ts:15-20` leaves the focus running after "complete", so time is counted until the app is reopened. REPRODUCED at function level, `SPECS/focus-replay.spec.ts`: `ELAPSED at reopen, 190 min { pressedAt10: 190, pressedAt5Overtime: 190 }`; expected 10 and 30. Pause the focus at `atMs` in that branch.

### 2. The app crashes at every launch on Android 7.0 and 7.1 (API 24 and 25)

- **Where:** `JAVA/NetworkWatcher.kt:41`, called unconditionally from `JAVA/MainActivity.kt:107`.
- **Rule:** `registerDefaultNetworkCallback(callback, Handler)` exists only from API 26 (`platforms/android-36/data/api-versions.xml:40987`). The one-argument version is API 24.
- **Why it is not caught:** The missing method throws `NoSuchMethodError`. The catch at line 43 handles only `RuntimeException`.
- **Evidence:** TRACED. High only for those devices, which are probably few. The Rust build uses `apiLevel = 28`, so I could not tell whether the app works on API 24-27 anyway.
- **Fix:** Raise minSdk to at least 26. Otherwise use the one-argument version below 26 and post to the main thread.

## Medium

### 3. "Pause" pressed on the notification can come back as running overtime

- **Where:** `TM/hooks/nativeFocusReconcile.ts:29-39` together with the interval in `TM/hooks/useFocusTicker.ts:66-95`. Native only queues the pause. The JS timer keeps ticking in the background and marks the focus finished at its original end. On return the queued action sees "not running" and toggles it back on.
- **Trigger:** 25-minute focus, Pause from the notification at 10 minutes, reopen after the original end. The process must stay alive with its timers running.
- **User sees:** A focus paused with 15 minutes left is running in overtime, and the paused time is counted as work.
- **Evidence:** REPRODUCED, `SPECS/focus-replay.spec.ts`: `PAUSE { running: true, isOvertime: true, remainingMin: 0, overtimeMin: 30, elapsedMin: 55 }`. The control, reopened before the original end, passes.
- **Fix:** Drain the queue before every tick, not only on visibilitychange. Alternatively, send the action to the live page even when it is in the background.

### 4. Notification buttons do nothing when another page is open

- **Where:** `JAVA/focus/TesseraFocusService.java:407-415`, `JAVA/focus/TesseraFocusHost.kt:161-164`, `TM/hooks/useTodosPlatform.ts:186-201`. While the activity is resumed, the action is only broadcast to `window.__tesseraOnNativeFocusAction`. That function exists only while the Todos page is mounted, and the action is not queued as a fallback.
- **Trigger:** Start a focus, open a wiki page, pull down the shade, press Pause, Complete or Continue.
- **User sees:** No effect. If the alarm was ringing it stops (lines 401-405), but the choice is lost.
- **Evidence:** The missing handler is REPRODUCED, `SPECS/focus-replay.spec.ts`: `UNMOUNTED undefined undefined`. The native half is TRACED.
- **Fix:** Handle and drain the actions in the always-mounted Todos provider, or queue the action when the page has no handler.

### 5. Back does nothing while a Todos dropdown is open

- **Where:** `REPO/packages/frontend/apps/android/src/back-button.ts:17-40`. `closeLayer(OPEN_LAYER)` matches `.popover-menu` or `role="menu"`, sends Escape and reports success. These menus ignore Escape. The code that would close them (`TM/hooks/useAndroidBackHandler.ts:169-177`) is therefore never reached.
- **Trigger:** Todos, open the workspace or timeframe dropdown, press Back. The Desk dropdowns (`TM/components/DeskScopeControls.tsx:70,131`) use the same class and also have no Escape handler (TRACED).
- **User sees:** Back is dead until they tap outside the menu.
- **Evidence:** REPRODUCED, `SPECS/back-popover.spec.ts`: `BACK x3 { menusOpen: 1, minimized: 0 }`, then `Todos own handler alone { handled: true, menusOpen: 0 }`. Element visibility is stubbed because happy-dom has no layout.
- **Fix:** In `closeLayer`, dispatch `tessera:close-popovers` and click the body for visible `.popover-menu` elements, or let these menus close on Escape.

### 6. Reminders ring at the wrong local time after a time zone change

- **Where:** `restore` and `arm` in `JAVA/focus/TaskReminders.kt` (line 70 and 133 onward) re-arm the old absolute time on TIMEZONE_CHANGED. `TM/hooks/useTaskDueAlerts.ts:50-62` recomputes only when todos change.
- **Trigger:** A todo is due at 09:00, the phone changes zone, and no todo changes before then.
- **User sees:** The reminder fires hours early or late.
- **Evidence:** REPRODUCED for the JS side, `SPECS/timezone.spec.ts` (Kolkata to London): `syncCalls: 1`, armed `03:30`, wanted `09:00`. The native side is TRACED.
- **Fix:** Store the local date and time and recompute in the receiver. Re-syncing JS on return to the foreground helps only once the app is opened.

### 7. Embedded web pages can call the native `TesseraAndroid` bridge

- **Where:** `JAVA/focus/TesseraFocusHost.kt:37`.
- **Rule:** `addJavascriptInterface` exposes the object to every frame, including cross-origin and sandboxed iframes with scripts allowed, at all API levels. The generic embed block accepts any https page with `sandbox: 'allow-scripts'` (`REPO/blocksuite/affine/blocks/embed/src/embed-iframe-block/configs/providers/generic.ts:86`).
- **Trigger:** Open a document that embeds a hostile or compromised page.
- **User sees:** That page could cancel all reminders (`syncTaskReminders('[]')`), stop the timer, post Atlas notifications or replace the alarm tone. I found no direct access to documents through it.
- **Evidence:** TRACED. No exploit was run.
- **Fix:** Use `WebViewCompat.addWebMessageListener` limited to the app origin, as Capacitor does. A smaller step is a per-launch token given only to the main frame.

## Low

### 8. Tone preview and "Test Alarm" are cut off while Todos is mounted

- **Where:** `TM/hooks/useFocusPlatform.ts:160-243`. The effect depends on tone and volume. With no focus active it sends ACTION_STOP, which also stops previews (`TesseraFocusService.java:485-500`).
- **Trigger and result:** With no focus running, pick a tone or move the volume slider during Test Alarm. The sound stops almost at once.
- **Evidence:** REPRODUCED, `SPECS/tone-preview.spec.ts`: `PICK [ 'PREVIEW bell 85 single=true', 'ACTION_STOP' ]` and `SLIDE [ 'VOLUME 60', 'ACTION_STOP' ]`. The spec uses the real hooks, but the settings screen's change handlers are copied into it.
- **Fix:** Send the stop only if a focus had been synced before.

### 9. A stray "Deep Focus" notification stays after a tone test

- **Where:** `TesseraFocusService.java:242-248` and `264-280`.
- **Rule:** `stopSelf(startId)` stops the service only if that id is the latest start. A volume change during the test creates a newer id, so the preview's own stop is ignored.
- **Trigger and result:** Open Settings over a wiki page, run Test Alarm, move the volume, wait 10 seconds. The foreground service and its focus notification remain.
- **Evidence:** TRACED in Java. The spec confirms JS never sends a stop: `SETTINGS-ONLY [ 'PREVIEW chime 85 single=false', 'VOLUME 60' ]`.
- **Fix:** In the callback, when no timer is active, call `stopForegroundCompat()` and `stopSelf()` without an id.

### 10. A cancelled update installer is opened again every 6 hours

- **Where:** `JAVA/plugin/AtlasUpdatePlugin.kt:193-198` resolves as soon as the installer opens. `REPO/packages/frontend/core/src/modules/atlas-update/index.ts:113-120` can therefore never see a cancel. The comment at lines 48-53 promises no retry until the next start.
- **Trigger and result:** Cancel the system installer and leave the app running. The prompt returns at each check.
- **Evidence:** REPRODUCED, `SPECS/updater-cancel.spec.ts`: `INSTALLER OPENED 5` after 24 simulated hours. Separately, TRACED: a check that runs in the background can be blocked by the Android 10+ background-activity-start limits, while the UI still says "Finish the update in the system installer."
- **Fix:** On Android, treat a version as offered once the installer has opened, and open it only while the app is visible.

### 11. "Allow Alerts" becomes a dead button after two refusals (Android 13+)

- **Where:** `JAVA/focus/TesseraFocusBridge.kt:158-170`.
- **Rule:** After two denials the system no longer shows the POST_NOTIFICATIONS dialog. On API 33+ this method has no settings fallback, although `TM/hooks/androidFocusPermissions.ts:74-76` sends users to this button.
- **User sees:** Nothing happens on tap, and reminders stay invisible.
- **Evidence:** TRACED.
- **Fix:** Open `ACTION_APP_NOTIFICATION_SETTINGS` when the dialog can no longer be shown.

### 12. The "App Info" button does nothing

- **Where:** `TM/components/AndroidPermissionSettings.tsx:151` ends in `raw.openAppDetailsSettings?.()` (`TM/services/native/tauriAndroidPlugin.ts:193`). No Kotlin or Java method has that name, and the optional call hides it.
- **Evidence:** TRACED by a search of the Android sources.
- **Fix:** Add the bridge method using `ACTION_APPLICATION_DETAILS_SETTINGS`.

### 13. A reboot drops a running focus or break alarm

- **Where:** `JAVA/focus/TaskReminderReceiver.kt` restores only todo reminders.
- **Rule:** AlarmManager alarms are cleared at reboot, and nothing re-arms the saved timer.
- **User sees:** No alarm at the end unless the app is opened first.
- **Evidence:** TRACED.
- **Fix:** Re-arm the saved end time in the same receiver.

### 14. Old update files are never deleted

- **Where:** `AtlasUpdatePlugin.kt:115-128`. Installed APKs, and `.part` files left when the process is killed mid-download, stay in `cacheDir/atlas-updates`.
- **User sees:** Growing cache use until Android or the user clears it.
- **Evidence:** TRACED.
- **Fix:** At check time, delete everything in that folder except the current APK.

## Read and found sound

- **Permission fix number 4:** `canInstall`, the once-per-start permission page and the retry on return all look right. I read its three existing tests but did not run them. Finding 10 is a separate gap.
- **Update checks:** signature, SHA-256, size, package name, version code, HTTPS and redirect list, and a non-exported FileProvider.
- **Alarms:** completion is handled once even though two paths trigger it, request codes do not collide, and a reminder is consumed once.
- **Manifest:** exact-alarm permissions, the specialUse service declaration, non-exported receivers and service, and immutable PendingIntents.
- **Other:** Google token encryption, per-space locking in the storage plugin, and Back asking before an unsaved Todos draft is discarded.

## Not confirmed

- After a system restart of the service, `startForeground` (`TesseraFocusService.java:191-219`) has no try/catch. I could not establish whether Android 12+ would reject it there.
- The exported `affine://` link filter kept from upstream could catch the real AFFiNE app's sign-in return if both are installed. I did not trace what Atlas does with it.

## Not covered

- The Rust storage pool, FileSaver, MobileBackPlugin, the Android sync files in atlas-shared, the media and OAuth bridge, and tone synthesis.
- Real-device behaviour of any finding.

The first spec re-run hit `ENOSPC: System limit for number of file watchers reached`. I turned file watching off in the spec config only and changed no system setting.
