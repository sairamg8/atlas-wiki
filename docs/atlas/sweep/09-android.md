# Sweep 9 · Android app

What the marks mean: [README](README.md). The layout at 390 px is a column in Sweeps 1 to 7. This part is what only a phone has. "phone" needs your phone; the open list for it is in [KNOWN-BUGS.md](../KNOWN-BUGS.md).

## Install and life of the app

| ID  | Do this                                                       | This must happen                         | Where    | State |
| --- | ------------------------------------------------------------- | ---------------------------------------- | -------- | ----- |
| AN1 | Install over the old version                                  | Notes, todos and sign-in are still there | phone    | ◐     |
| AN2 | Update inside the app: permission, download, cut-off, refused | Message and a second try                 | emulator | ☐     |
| AN3 | Android ends the page or the app in the background            | Opens at the same place, text is there   | emulator | ◐     |
| AN4 | Turn the phone, split screen, change of the font size         | Typed text stays, nothing is cut off     | emulator | ☐     |
| AN5 | Phone restarts                                                | Reminders and a running focus go on      | emulator | ☐     |
| AN6 | Storage of the phone is full                                  | A message, old notes are safe            | emulator | ☐     |
| AN7 | Android 8, the lowest version, and the newest one             | It starts, notes can be written          | emulator | ☐     |
| AN8 | Tablet, 800 and 1280 px wide                                  | Each page is usable                      | emulator | ☐     |

## Screen and touch

| ID   | Do this                                                | This must happen                               | Where    | State |
| ---- | ------------------------------------------------------ | ---------------------------------------------- | -------- | ----- |
| AN9  | Each page of Sweeps 1 to 7 at 360 px and in landscape  | Every button can be reached                    | emulator | ☐     |
| AN10 | Status bar, camera hole, gesture bar, light and dark   | Nothing lies under them, the clock is readable | emulator | ◐     |
| AN11 | Long press, swipe, scroll in a scroll area, double tap | Does what it says, no accidental drag          | emulator | ☐     |
| AN12 | Font size 130 % and 200 %                              | Texts and buttons stay usable                  | emulator | ☐     |
| AN13 | Todos: bottom bar, More, round button                  | Each entry, not over other buttons             | emulator | ☐     |

## Back

| ID   | Do this                                                                | This must happen                                | Where    | State |
| ---- | ---------------------------------------------------------------------- | ----------------------------------------------- | -------- | ----- |
| AN14 | Back on every page, menu, dialog, panel, side bar, full-screen picture | Closes only the top one                         | emulator | ☐     |
| AN15 | Back with unsaved text in a todo and a habit                           | Asks first                                      | emulator | ☐     |
| AN16 | Back on the first page                                                 | Leaves the app, it stays open in the background | emulator | ☐     |

## Keyboard and editor

| ID   | Do this                                                                       | This must happen                  | Where    | State |
| ---- | ----------------------------------------------------------------------------- | --------------------------------- | -------- | ----- |
| AN17 | Type fast, correct, choose a suggestion, delete with a held key, emoji, voice | No lost or doubled letters        | phone    | ☐     |
| AN18 | Bar over the keyboard: each button                                            | It works and the keyboard stays   | emulator | ☐     |
| AN19 | Cursor near the bottom, long doc, table, code                                 | The cursor stays in view          | emulator | ☐     |
| AN20 | Select text, copy, paste from another app                                     | The right text                    | emulator | ☐     |
| AN21 | Previews of Mermaid and Typst, a PDF in a doc                                 | They are drawn                    | emulator | ☐     |
| AN22 | Physical keyboard                                                             | Shortcuts work                    | emulator | ☐     |
| AN23 | Canvas with the finger: move, zoom, draw, edit a note                         | Works, or is clearly switched off | emulator | ☐     |

## Reminders and focus

| ID   | Do this                                                                      | This must happen                                    | Where    | State |
| ---- | ---------------------------------------------------------------------------- | --------------------------------------------------- | -------- | ----- |
| AN24 | App open, closed, phone locked, one week not opened                          | Rings on time with the chosen sound for 45 seconds  | phone    | ☐     |
| AN25 | Done and Snooze from the notification, app closed                            | The todo or habit is right at the next start        | phone    | ◐     |
| AN26 | Each permission refused, and refused twice                                   | The app says what is missing and opens the settings | emulator | ☐     |
| AN27 | Battery saver, "Pause app activity if unused"                                | Rings, or the app warns                             | phone    | ☐     |
| AN28 | Change of the time zone and of the clock                                     | The clock time stays                                | emulator | ☐     |
| AN29 | Todo done on the computer                                                    | Its notification goes away after the sync           | phone    | ☐     |
| AN30 | Focus: notification with its buttons, floating bubble, restart in the middle | Time is right, one end signal                       | emulator | ☐     |
| AN31 | Each tone, melody, own sound, alarm sound of the phone, volume zero          | It is the chosen one                                | phone    | ☐     |

## Files, internet, other apps

| ID   | Do this                                                         | This must happen                           | Where    | State |
| ---- | --------------------------------------------------------------- | ------------------------------------------ | -------- | ----- |
| AN32 | Choose a file, photo, video; save a file                        | It arrives; the saved file is in Downloads | emulator | ☐     |
| AN33 | Google sign-in, Cancel, change of the network in the middle     | It ends well or says why                   | phone    | ☐     |
| AN34 | Sync on Wi-Fi, on mobile data, without internet, in flight mode | State is right, goes on by itself          | phone    | ☐     |
| AN35 | A file over 5 MB with the app in the background                 | It arrives                                 | phone    | ☐     |
| AN36 | A link to a web page and to a doc                               | Browser, or the doc                        | emulator | ☐     |
