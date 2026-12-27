# Atlas bug hunt in the cloud · 24 December 2026

Branch `claude/busy-keller-jn2nbe`, cut from `atlas` at `11169711bf` (23 December, 18:05). The request was to hunt for bugs, reproduce and fix them, check the UI on Android and desktop, and make the apps smaller. The user stopped the work to go on locally.

**State: everything below that `atlas` lacked was taken over on 24 December.** The commits are in [KNOWN-BUGS.md](../KNOWN-BUGS.md). The branch is not needed any more, and it must not be merged.

Why not merged: on the same day the local sessions fixed many of the same findings on `atlas` (now `318d267f4b`). A merge conflicts in 43 files. Take over only what `atlas` does not have, see the next section.

IDs: C, T, D, E, A and U are those of the [hunt of 23 December](../bug-hunt-2026-12-23/RESULTS.md). W1 is from the local hunt of 24 December. X are new here. Paths are under `packages/frontend/` unless they start with `packages/`.

## What to take over

| Step | Commit      | Brings, and `atlas` lacks it               | Already on `atlas`   | Conflicts with `318d267f4b`            |
| ---- | ----------- | ------------------------------------------ | -------------------- | -------------------------------------- |
| 1    | `72618bc65` | **X13**, X1, X2, X3, X4: data loss         | -                    | none                                   |
| 1    | `fc9a6f7`   | D10                                        | -                    | none                                   |
| 1    | `cc7c89c`   | X5, X6: battery and mobile data            | -                    | none                                   |
| 2    | `01fa9e5`   | X7 and the smaller apps                    | -                    | 1, `apps/android/App/app/build.gradle` |
| 3    | `0dfac74`   | X8 to X12                                  | -                    | 3, reminders on desktop and Android    |
| 4    | `c0eb9e5`   | E5, E6, E7, E8, E10, E11, E12, U2, U3, A10 | E1, E3, E4           | 5, updater and settings file           |
| 4    | `2b467b8`   | A2, A8, A9, A11, A12, A13, A14             | A4, A5, A6, A7       | 8, reminders and back button           |
| 4    | `9fd3137`   | D9, D11, E9                                | D1, D2, D3, D5 to D8 | 12, Drive sync                         |
| 4    | `128cde4`   | C8, C9, C10                                | C4, C5, C6, C7       | 10, folders, clipboard, select all     |
| skip | `8ad6deb`   | nothing                                    | T4, T6, T7           | 6                                      |
| skip | `2a072b1`   | nothing                                    | W1                   | 2                                      |

Step 1 was tried with git only: the three commits apply one after the other without a conflict. The result was **not** built or tested. In step 4 keep the version of `atlas` for the findings it already has, and add only the others by hand.

The last commit of the branch (X14 and this list) comes after step 1 and touches only Android files.

## New bugs

| ID      | What went wrong                                                                                                                                                                      | Where                                                                               | How it was shown                                                                                  |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **X13** | **After the disk was full once, every later save answered "Ok" and wrote nothing until a restart.** Other connections got "database is locked". Desktop and Android share this code. | `native/nbstore/src/storage.rs`                                                     | real app on a really full disk: 0 of 12 edits survived, now 12 of 12. Rust test fails on old code |
| X4      | One failed save ended the save loop for good, without a word. Now it goes on, and a notice says "Your latest changes are not saved" until they are.                                  | `packages/common/nbstore/src/frontend/doc.ts`, `core/.../use-save-error-notice.tsx` | test, real app                                                                                    |
| X2      | Deleting a workspace on a full disk hid the original. A damaged database could not be deleted.                                                                                       | `apps/electron/src/helper/workspace/handlers.ts`, `core/.../impls/local.ts`         | test                                                                                              |
| X1      | A restored or imported workspace was never uploaded to Drive.                                                                                                                        | `native/nbstore/src/doc.rs` (`set_space_id`)                                        | test                                                                                              |
| X3      | Full Backup of a Drive workspace could miss attachments that were not downloaded yet.                                                                                                | `core/.../workspace-setting/storage/export.tsx`                                     | test                                                                                              |
| X8      | Android 12 and later: a refused foreground start of the focus timer crashed the app.                                                                                                 | `apps/android/.../focus/TesseraFocusService.java`                                   | simulated Android, fails on old code                                                              |
| X14     | When Android stops the process of the web page (little memory, or a crash), the whole app ends, with a running focus. Now the page opens again.                                      | `apps/android/.../PageRecovery.kt`, `MainActivity.kt`                               | seen in the emulator. 2 tests pass. **Not tried in the running app**                              |
| X5      | The hidden Android app asked Drive every 30 seconds. Now every 10 minutes.                                                                                                           | `packages/common/nbstore/src/impls/gdrive/`, `apps/android/src/nbstore.worker.ts`   | test                                                                                              |
| X6      | The desktop app in the tray never learned that a todo was completed on the phone, and still reminded. Now it looks at most every 60 seconds.                                         | `tessera-module/src/hooks/useDriveSyncEffects.ts`                                   | test                                                                                              |
| X9      | A late reminder still said "Due now" or "Due in 5 min". Now "Due at 13:47", with the day if that is not today.                                                                       | `apps/electron/src/main/tessera-focus/reminders.ts`, `TaskReminders.kt`             | real app; the Android test fails on old code                                                      |
| X7      | The desktop build went on after a failed step and packaged the last working build.                                                                                                   | `apps/electron/scripts/generate-assets.ts`                                          | old script exit 0, new script exit 1                                                              |
| X10     | The search box showed the Mac key `⌘K` on Linux. Now `Ctrl K`.                                                                                                                       | `tessera-module/src/components/AppChrome.tsx`                                       | real app                                                                                          |
| X11     | Typing `@` in a note offered "Invite…", which opened an empty settings page. Removed.                                                                                                | `core/src/modules/at-menu-config/services/index.ts`                                 | real app                                                                                          |
| X12     | The Journals tab had no name.                                                                                                                                                        | `core/src/desktop/pages/workspace/journals/index.tsx`                               | real app                                                                                          |

## App size

| What                                  | Before   | After                                                   |
| ------------------------------------- | -------- | ------------------------------------------------------- |
| Android release APK for phones, arm64 | 126.2 MB | about 63 MB **expected, not built yet**                 |
| Desktop files, packed as in the rpm   | 175.2 MB | 134.4 MB, of which 15 MB come from stronger compression |
| Desktop folder                        | 457 MB   | 429 MB                                                  |

The desktop numbers are the packed folder (xz level 2 before, level 6 now), not a finished rpm. The APK loses 18 MB of source maps, about 22 MB of old AFFiNE media that nothing used, and stores the native library compressed. Android unpacks that library when it installs the app.

## What was checked in the real desktop app

The packaged Linux app ran on a virtual screen with real system notifications: workspace, todos, note, canvas, journals, folder, search and settings.

- A reminder comes on time with the window open, and with the app closed to the tray. A click opens the window.
- Reminders missed while the app was closed show once at the next start. A completed todo stays silent.
- The time zone changed to India: 18:00 stays 18:00.
- Full disk: see X13 and X4, also after `kill -9`.

## What was not checked

- **The Android screens.** Android 14 booted in an emulator without hardware support, and the app installed and started. Then the emulator's own web engine (WebView 113) crashed, with a plain test page too. So this is the emulator, not Atlas. The laptop's emulators can do this check.
- Nothing ran on a real phone, with a real Google account or against the real Drive (#493). Battery saver was not tried.
- The arm64 release APK was not built with the changes. Not checked either: whether the native library runs on Android 8, the lowest version since A2.
- The whole unit suite did not run once more after X1 to X13. The touched suites did: 24 Android, 36 Rust and all changed specs pass, `yarn typecheck` and lint are clean.
- E12 (Google sign-in address of the installed package) was not tried in the package.

## Open decisions

- **T5** (#643): signing in to another Google account uploads the first account's todos into it.
- The Android updater downloads the whole APK on mobile data too. Should it wait for Wi-Fi? Someone who only has mobile data would then never get updates.

## Reviewed, no change needed

- `allowBackup="true"`: the Google token is encrypted with a key that never leaves the phone, and the install ID is kept out of backups.
- `usesCleartextTraffic="true"`: needed for own servers on the local network. `AffineWebViewClient` refuses plain addresses outside it.
