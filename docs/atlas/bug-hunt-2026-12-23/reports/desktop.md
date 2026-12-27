> **Checked on 23 December 2026.** All 14 tests were run a second time and fail for the stated reason. The code was read for every finding. Finding 2 is the same bug as Todos finding 3 and is rated high in RESULTS.md. IDs there: E1 to E12.
>
> **Fixed since:** finding 2 in `79f7efc1d0`, 1 in `759e0101cb`, 3 in `8f6fa115ab`, 4 in `a46b976e06`.

DESKTOP AND UPDATER BUG HUNT: branch `atlas` at 5ca3998270, 23 December 2026

I found 12 issues: 4 medium and 8 low, none high. Nine are fully or partly reproduced and three are traced only. No tracked file changed. I did not run the real app, `rpm`, `pkexec` or any release script.

Specs and log are in `<repo>/.atlas-sync/resume/bug-hunt-2026-12-23/electron/` (`repro.log`). The specs assert the correct behaviour, so all 14 tests fail on this revision. To run them from the repo root on Node 22:

`node_modules/.bin/vitest run --config .atlas-sync/resume/bug-hunt-2026-12-23/electron/vitest.config.ts --maxWorkers=2`

Path shorthand:

- `E/` = `packages/frontend/apps/electron/src/main/`
- `C/` = `packages/frontend/core/src/`

## MEDIUM

**1. Every open tab runs its own updater, and `install` has no lock.**

- **Where:** `E/atlas-update.ts:202` (`check` is shared at 138-143, `install` is not). The per-tab state is `lock` and `declined` in `C/modules/atlas-update/index.ts`. `RootWrapper` mounts it (`C/desktop/pages/root/index.tsx`), and each tab is a separate renderer.
- **Trigger A:** an update is ready and the user cancels the password prompt. They then open a new tab, or click a restored tab that was not loaded yet. 15 s later the prompt returns. The code comment promises "not retried until the next start".
- **Trigger B:** the prompt is still open when a second tab reaches its 15 s check. Two `pkexec` prompts are then open at once. By code reading, the first success calls `app.exit(0)` while the second install is still pending.
- **Evidence:** REPRODUCED.
  - `updater.spec.ts`: "PROMPTS after one Cancel + one new tab: 2"
  - `main-update.spec.ts`: "pkexec prompts open at the same time: 2"
  - These use two hook instances and two handler calls, not two real tabs.
- **Fix:** in main, share one in-flight install promise and remember the declined version for the process lifetime.

**2. Todo reminders are late or lost after sleep, and lost if they came due while the app was closed.**

- **Where:** `E/tessera-focus/reminders.ts:60` and `:66`. Nothing in the app listens for `powerMonitor` `resume`.
- **Cause:** Node timers on Linux use a clock that stops during suspend. `arm()` also silently skips anything already past, and the renderer leaves past reminders out of the list it sends.
- **Trigger:**
  - Reminder due 10:00, laptop asleep 09:00 to 11:00: it shows at 12:00.
  - Same case, but any todo changes after wake (an edit or an incoming Drive sync): it never shows.
  - App closed at the due time and started 5 minutes later: it never shows.
- **Partial cover:** the Todos screen shows an in-app toast, but only while that screen is open and within 10 minutes after the due time.
- **Comparison:** Android handles this on purpose (`showMissed`, 24 h limit, in `TaskReminders.kt`). Desktop has no equivalent.
- **Related, TRACED:** the focus and break timers in `E/tessera-focus/index.ts:69` and `:86` use the same kind of timer.
- **Evidence:** REPRODUCED in `reminders.spec.ts`, with suspend simulated by moving the wall clock without the timers. No real suspend was done.
  - "due 10:00, awake at 11:00, shown at 12:00"
  - "shown after sleep + any todo edit: 0"
  - "shown after restart 5 min late: 0"
- **Fix:** re-arm on `powerMonitor.on('resume')`. Remove a reminder from the saved file when it is shown, and show saved ones up to 24 h overdue on sync and restore, as Android does.

**3. The whole update download must finish within 300 s, so slow connections can never update.**

- **Where:** `E/atlas-update.ts:90`. The one timeout signal also covers reading the body.
- **Trigger:** the current RPM is 173,667,249 bytes, which needs about 4.6 Mbit/s sustained. Below that, the download aborts, the partial file is deleted, and it restarts from zero at the next start or 6 h check.
- **User sees:** only Settings > About shows "The operation was aborted due to timeout". The data is used again on each try.
- **Evidence:** REPRODUCED in `main-update.spec.ts` with the limit scaled 1:1000 and data still arriving: "result: The operation was aborted due to timeout".
- **Fix:** use a stall timeout that resets on each chunk, or a much longer limit for the package than for `latest.json`.

**4. The new atomic settings save can corrupt the file or drop a change on quit.** The impact is large, but the window is only a few milliseconds.

- **Where:** `E/shared-storage/json-file.ts:124-131` and `149-156`. The async save and `flushSync` share one `.tmp` name, and line 131 clears `dirty` unconditionally.
- **Trigger A (corruption):** a value changes and the app quits while the async save is between opening and writing the `.tmp` file. `flushSync` renames that same file into place, then the async write puts older, shorter JSON over it. The next start cannot parse it, begins with `{}`, and the next save overwrites the file. All values in that file are lost, including settings and open tabs.
- **Trigger B (lost change):** a value changes during a save and the app quits within the next second. The save clears `dirty`, so the quit flush skips the change.
- **Evidence:** REPRODUCED in `storage.spec.ts`.
  - A, real file calls, with the quit timed to the moment `.tmp` appears: "quit during a real save: 40 of 40; broken settings files: 39". This shows what happens inside the window, not how often users hit it.
  - A, next start: "settings after next start: {}"
  - B: "memory dark disk after quit flush light"
- **Fix:** give each write a unique temp name, and replace the boolean with a revision counter so a save only marks clean the revision it wrote. An older async save must also not rename over a newer flush.

## LOW

**5. A failed install is never announced.**

- **Where:** `C/modules/atlas-update/index.ts`, `cycle()`. It shows a green "Installing Tessera Atlas X…" toast, but the `catch` only sets text for Settings > About.
- **Evidence:** REPRODUCED in `updater.spec.ts`: "success toasts 1 error toasts 0".
- **Fix:** call `notify.error` with the real text when the failure follows that toast.

**6. A run killed by power loss leaves the AFFiNE updates panel stuck on "Checking…".**

- **Where:** `E/atlas-upstream.ts:67-94` returns `status.json` without checking that a process is alive. `C/desktop/dialogs/setting/general-setting/about/upstream.tsx:160` then disables Check now, Update and the channel switch. `affine-update-prompt.tsx` also hides the prompt.
- **App and script disagree:** `upstream-sync.sh` has an EXIT trap, but the build and publish phase of `update-and-publish.sh:63` has only an ERR trap. A normal shutdown or SIGTERM during that phase therefore also leaves "running".
- **Recovery:** only the next `sync-status start` clears it, for example the 09:00 timer if installed. By then Atlas is merged but unpublished, the offer is gone, and nothing says so.
- **Evidence:** the app half is REPRODUCED in `upstream.spec.ts`: "state, three days later, no process: running". The script half is TRACED. I only confirmed on a three-line test script that an ERR trap does not run on SIGTERM.
- **Fix:** add an EXIT trap with `finish-if-running` to the script. In the app, treat "running" as stopped when neither `sync.lock` nor `update.lock` is held.

**7. Partial downloads are never cleaned up.**

- **Where:** `E/atlas-update.ts:165` and `:185`. Each attempt uses a new random `.part` name, and the cleanup deliberately skips `.part` files.
- **Trigger:** quit or crash during a download. Each time leaves up to 174 MB in `userData/updates`.
- **Evidence:** REPRODUCED in `main-update.spec.ts`: both planted `.part` files are still there after a successful download.
- **Fix:** delete old `.part` files before starting a download. `activeCheck` already ensures only one runs.

**8. "Not now" in Settings, or in another tab, does not close the AFFiNE prompt.**

- **Where:** `notNow` is per-hook state in `C/modules/atlas-update/upstream.ts`, and `affine-update-prompt.tsx` only dismisses when the release changes. Each loaded tab also shows its own prompt.
- **User sees:** the prompt with an active Update button stays for up to 24 h after they declined.
- **Evidence:** REPRODUCED in `updater.spec.ts` for the Settings case: "dismiss calls 5 min after Not now: 0". The other-tab case is TRACED.
- **Fix:** re-read `localStorage` in `refresh()`, and dismiss when `offer.tag === notNow`.

**9. A double click on "Sign in with Google" can show a code that is not being polled.**

- **Where:** `E/gdrive/index.ts:81-94`. There is no `gen` or abort check after `await requestDeviceCode`, nor in the outer `catch`. The button stays enabled until the code arrives.
- **Trigger:** two clicks where the first request answers last. The user enters the displayed code, but sign-in never completes. Two browser pages open in any order.
- **Evidence:** REPRODUCED in `signin.spec.ts`: "shown: CODE-1 polled: [ 'dev2' ] browser pages: 2".
- **Fix:** return early if `controller.signal.aborted || gen !== authGeneration` after the await and in the outer `catch`.

**10. The restart after an update skips all quit cleanup.**

- **Where:** `E/atlas-update.ts:213`. `app.exit(0)` does not emit `before-quit`, so neither `flushSync` nor any `beforeAppQuit` handler runs, including the one that aborts an active recording.
- **User sees:** changes to settings or tabs from the last second are lost.
- **Evidence:** TRACED, relying on Electron's documented `app.exit` behaviour.
- **Fix:** use `app.relaunch(); app.quit();`, which already destroys the windows in cleanup.

**11. An app started minimized to the tray polls Drive every 5 s instead of every 30 s.**

- **Where:** `packages/frontend/apps/electron-renderer/src/background-worker/index.ts:38` starts with `hidden = false`. `E/events.ts` does not replay the current value to new subscribers, except for `power:power-source`.
- **Trigger:** "Start minimized" is on. No change event fires until the window has been shown.
- **User sees:** nothing directly; it costs battery and Drive requests.
- **Evidence:** TRACED.
- **Fix:** send the current `appHidden$` value on subscribe, as is done for the power source.

**12. The packages register the wrong link type.**

- **Where:** `packages/frontend/apps/electron/forge.config.mjs:25` builds it from `productName`, giving `tesseraatlas`. The app handles `tessera-atlas://` (`E/deep-link.ts`).
- **Evidence:** TRACED, and confirmed in the built 1.0.2 deb: `MimeType=x-scheme-handler/tesseraatlas;`.
- **Impact:** probably small. The app also registers the right scheme at run time, so this mainly affects links opened before the first start. I did not test it on a desktop.
- **Fix:** use the literal `x-scheme-handler/tessera-atlas`, and the same for `schemes` at line 376.

## DOCUMENTATION MISMATCH

`docs/atlas/UPDATER-PLAN.md` says automatic downloads are opt-in, another feed URL can be saved, and a blank URL turns checks off. The code always uses `DEFAULT_FEED` with `download: true`, and Settings has no such control. Users cannot turn off the 174 MB download or the password prompt.

## CHECKED AND FOUND SOUND

- **Update file checks:** signature, product, version comparison, package name, size and SHA-256. Redirects are limited to HTTPS and the allowed hosts. The file is hashed again before install.
- **Install step:** the dry run comes before `pkexec`, and arguments are passed without a shell.
- **22 December desktop fixes 1, 2, 3 and 5:** approval is bound to tag and commit in the app and again in both scripts, offers are filtered by followed channel, and log descriptors are closed. I found no gap. I read these and did not re-run the old specs.
- **Window, tab, worker and helper lifecycle changes:** guards for windows closed during startup, port ownership and quit re-entry (reading only).
- **Other:** tab icon names match the saved-state schema, a second app instance does not write settings, and Drive account file writes are queued and atomic.

## NOT COVERED

- Anything in a running Electron app: real tabs, a real polkit prompt, real suspend, or relaunch after an RPM replaces the binary.
- The RPM's own metadata, because `rpm` is not available in this environment.
- Android fix 4 and Drive fixes 6 to 8 from 22 December.
- `minimize-to-tray` on real X11 or Wayland, and the recording code beyond its diff.
