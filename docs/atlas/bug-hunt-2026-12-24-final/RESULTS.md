# Atlas last bug hunt · 24 December 2026

Branch `claude/compassionate-gauss-j5m4y3`, cut from `atlas` at `275201a504`. The hunt read the code of `84e58716c2` by feature and usage and found 13 bugs. Here each one got a test that fails on the old code, then the smallest fix.

**State: all 13 were real and are fixed, and so are two more that were seen on the way (L14, L15).** Merged into `atlas` on 25 December, not released. What still needs a real phone is [below](#not-checked).

Paths are under `packages/frontend/` unless they start with `packages/`. "Old: 5 red" means that 5 of the new or changed tests failed before the fix.

## The 13 bugs

| ID  | Severity | What went wrong                                                                     | Commit    |
| --- | -------- | ----------------------------------------------------------------------------------- | --------- |
| L1  | serious  | Reminders ended after 7 days (habits) or 30 dates (todos) when Atlas was not opened | `34d6aed` |
| L2  | medium   | Changing the times of a habit could undo a finished day and end the streak          | `2aa3f3f` |
| L3  | medium   | A new habit with "Ring again" rang at once for times already past                   | `031e76f` |
| L4  | medium   | The day a habit was made counted its past times as missed                           | `7c5ccb8` |
| L5  | medium   | An open habit form wrote old values over a change from another device               | `93295ba` |
| L6  | medium   | "Up next" picked blocked, on hold and future todos                                  | `b6220c8` |
| L7  | low      | Android: "Device Default Alarm" rang the chime                                      | `bd388b7` |
| L8  | low      | A todo with a reminder of 1 hour showed "Select…"                                   | `4cc0ce6` |
| L9  | low      | Back and Escape did nothing on a changed habit form                                 | `47a4703` |
| L10 | low      | Desktop: Done in one tab reached a workspace in another tab late                    | `887cccd` |
| L11 | low      | A deleted habit left its ticks in the database and on Drive                         | `60b5d6c` |
| L12 | low      | A long workspace name in Telugu or Hindi never reached Drive                        | `97ee74a` |
| L13 | low      | Full localStorage: Done and Snooze from the phone could be lost                     | `77e9347` |

`4dcac5a` holds what the type check, the formatter and the linter asked for at the end. It changes no behaviour.

### L1 Reminders end when Atlas is not opened

- **Cause:** the app handed over a fixed list of dates, and only the app could make a longer one.
- **Fix:** the app now sends the next alarm of each habit time or repeating todo, with the days of the week it comes on. The phone (`TaskReminderDates.kt`) and the desktop app (`tessera-focus/next-dates.ts`) make the date after it themselves. A new notification takes the place of the one from the day before, because Android shows at most 50 per app.
- **Limit:** a todo that repeats monthly still gets 30 dates, which is 30 months.
- **Checked:** old: 7 red on the desktop, 8 on Android, 11 in the shared code. The Android tests move a simulated clock over months, also with Done, Snooze, a restart and another time zone. More in [habit-tracker.md](../habit-tracker.md).

### L2 A finished day is undone by new times

- **Cause:** new times counted from today, and today's ticks belonged to the old times.
- **Fix:** when today is finished, the new times start tomorrow. The form already shows them. `core/src/modules/habits/services/habits.ts`.
- **Detail:** a time that was removed and added again _unchanged_ kept its tick before too. The tick was lost when the new row had another time.
- **Checked:** old: 7 red.

### L3 and L4 The day a habit is made

- **Cause:** nothing compared the times of the first day with the moment the habit was made.
- **Fix:** times before that moment do not ring (`alerts.ts`) and do not count as missed (`stats.ts`). You can still tick them on that day.
- **Checked:** old: 2 red.

### L5 The form overwrites another device

- **Cause:** Save wrote every field of the form, also those nobody had touched.
- **Fix:** Save writes only what was changed in the form.
- **Checked:** two devices with one database each. Old: 2 red.

### L6 "Up next" picks the wrong todo

- **Cause:** the list left out only todos that were done or deleted.
- **Fix:** it also leaves out blocked, on hold and due after today. Overdue and undated ones stay. `tessera-module/src/hooks/useAutoStartNext.ts`.
- **Also fixed:** a todo that was blocked or completed _during_ the countdown was still started.
- **Checked:** old: 4 of 5 red.

### L7 "Device Default Alarm" rings the chime

- **Cause:** `ensureChannel` looked for a sound file `tone_system`, which does not exist, and fell back to the chime.
- **Fix:** this tone uses the alarm sound that is set on the phone. `focus/TaskReminderNotification.kt`.
- **Checked:** Kotlin test with the real notification channel of a simulated Android. Old: red. **Nobody has heard it on a phone yet.**

### L8 A reminder of 1 hour shows "Select…"

- **Cause:** 60 minutes was a known value without an option in the list.
- **Fix:** the option "1h before". `tessera-module/src/components/ZenDueTimeRow.tsx`.
- **Checked:** the test shows every value. Old: 2 of 9 red.

### L9 Back and Escape on a changed form

- **Cause:** a changed form ignored Escape, and Back on Android only sends Escape.
- **Fix:** both now ask "Discard changes?" with "Keep editing" and "Discard". A second Back keeps the text. `habit-form.tsx`.
- **Also fixed:** the X of the form threw the text away without a question. Now it asks too. Cancel still closes at once.
- **Checked:** with the real dialogs of the app, not stand-ins. Old: 2 of 3 red.

### L10 A press reaches another tab late

- **Cause:** a press was announced only inside its own tab.
- **Fix:** a tab also listens for presses that another tab saved. `tessera-module/src/services/habitReminders.ts`, `core/src/modules/habits/alarms.ts`.
- **Checked:** old: red. A small program with two tab views in the real Electron showed that such an announcement arrives after a few milliseconds, also in a hidden tab. The whole desktop app was not started for it.

### L11 A deleted habit leaves its ticks

- **Cause:** deleting a row removed only the fields named in the schema. Ticks, times and snoozes have names of their own.
- **Fix:** in tables that allow such fields, deleting removes all of them. `packages/common/infra/src/orm/core/adapters/yjs/table.ts`. The only other table of this kind is `docProperties`, and Atlas never deletes from it. All other tables work as before.
- **Limits:** the leftovers of habits deleted _before_ this version stay. A tick that another device makes offline after the deletion stays as one field in the deleted row. The habit does not come back (Y4). Yjs also keeps the bare names of removed fields inside its file, without their values.
- **Checked:** old: 2 red, one with two devices.

### L12 A long name never reaches Drive

- **Cause:** the name was cut at 80 characters, but Drive counts bytes, and a Telugu or Hindi letter has three.
- **Fix:** it is cut at 115 bytes, and never inside a letter with its vowel sign or inside an emoji. `packages/common/nbstore/src/impls/gdrive/workspaces.ts`. Workspaces that have no name on Drive get it at the next start.
- **Checked:** the simulated Drive now refuses what is over 124 bytes. Old: 3 of 4 names red. Not tried on the real Drive.

### L13 Full localStorage loses Done and Snooze

- **Cause:** saving failed after the phone's list was already emptied. This lost the presses on todos of the same moment too.
- **Fix:** what does not fit waits in memory and is saved once there is room. `habitReminders.ts`, `alerts.ts`.
- **Limit:** a press for a workspace that is _not open_ is lost if the storage is full and the app is closed before that workspace is opened.
- **Checked:** old: 2 red, with a storage that refuses to grow.

## Two more, seen while fixing the 13

### L14 (low) A time added in the afternoon rings at once

- **What went wrong:** 08:00 was added to a habit at 15:00. With "Ring again" it rang at once, and the day counted it as missed. L3 and L4 had fixed this only for the day a habit is made.
- **Commit:** `2543410`.
- **Fix:** the new schedule keeps in `over` which of its times were over when they were chosen. On that day they do not ring and are not missed. You can still tick them. The same goes for the times of a day of the week that is switched on in the afternoon.
- **Checked:** `late-times.spec.ts`. Old: 4 of 4 red.

### L15 (low) Full localStorage stops the alarms inside the app

- **What went wrong:** when not even a few bytes fitted, `takeNewRings` failed, so no alarm was shown inside the app.
- **Commit:** `20fd90c`.
- **Fix:** the tab remembers the moment itself until there is room.
- **Checked:** `full-storage.spec.ts`. Old: red. Not tried in the running app.

## Tests at the end

| What                                                     | Result     |
| -------------------------------------------------------- | ---------- |
| Shared code: habits, Todos, Drive, database, Back button | 509 passed |
| `@tessera/module`                                        | 153 passed |
| Reminders of the desktop app                             | 33 passed  |
| Android, all unit tests                                  | 50 passed  |
| Type check, linter, formatter                            | clean      |

## Not checked

The cloud has no Android screen and no Google account. The list for a real phone is in [KNOWN-BUGS.md](../KNOWN-BUGS.md). The packaged desktop app was not started either.
