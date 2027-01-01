# Known bugs and open checks

Updated 1 January 2027. This is the one todo list for bugs in Atlas. The details stay in the reports of the hunts: [23 December](bug-hunt-2026-12-23/RESULTS.md), [24 December](bug-hunt-2026-12-24/RESULTS.md), [24 December, cloud](bug-hunt-2026-12-24-cloud/RESULTS.md), [24 December, last hunt](bug-hunt-2026-12-24-final/RESULTS.md) and [25 December](bug-hunt-2026-12-25/RESULTS.md).

How to use it: fix a bug with a test that fails on the old code, then delete its line here and name the ID in the commit. Numbers with `#` are records in the shared memory (`mem read 496`).

## Open bugs

- **TO29 Keys** (low): the todos in the Constellation are painted on a canvas, so Tab does not reach them. The list, the Desk and Ctrl+K open the same todos by keyboard. A fix is a new feature, so it waits for a decision.

On 30 December the real desktop app was used feature by feature, with a second device on a simulated Google Drive: Todos, habits, docs, canvas, search, journals, templates, folders, tags, collections, trash, import, export, backup, settings, both themes. What was wrong is fixed, see [below](#fixed-in-the-check-of-the-features-30-december). What nobody has tried yet is under "To check".

## Suspicions of the sweep, not checked yet

None. The last two, CA4 and CA8, were real and are fixed: the menu of a canvas on the Canvas page has "Rename", and the bar for several selected canvases has "Move to folder". Their tests passed on GitHub on 28 December: `canvas-menus.spec.tsx`, `canvas.spec.ts` and `tools/atlas/sweep-canvas-menus.mjs`.

## To check on a real phone, with a real Google account

Everything below is covered by tests with a simulated phone, clock and Drive, but has not run for real (#493, #667).

Confirmed on 24 December on a Samsung phone with Android 17, with the packages of `39ca476ef0`, `96824e176f` and `2d3e741b1b`:

- The update over the installed app kept the notes, the todos and the Google sign-in, and sync ended with "Synced".
- A reminder rang at the exact second with the app closed, and also with the phone locked. A late one said when the todo was due. It rang for 45 seconds and then stayed without sound.
- Snooze rang again 10 minutes later and Done ticked the todo off, both with the app closed.
- A reminder played the soft tone of Atlas for 45 seconds, not the sound of the phone. It still vibrates. Its notification went away when the todo was completed in the app.
- The close button of a message removed it at once.
- The focus timer ended on time with sound, vibration and its notification. Keep Going and Stop worked.
- The page came back by itself about 5 seconds after its process was ended (X14).

New with the last hunt:

- [ ] **L1** Habit alarms and a repeating todo still ring after more than a week without opening Atlas. Look at "Pause app activity if unused" in Android's settings of the app: Android stops all alarms of an app that was not opened for months.
- [ ] **L1** The notification of yesterday is replaced by the one of today. Done and Snooze on it work with the app closed.
- [ ] **L7** With the tone "Device Default Alarm" a reminder rings with the alarm sound of the phone, and it stops after 45 seconds.
- [ ] **L9** Back on a changed habit form asks "Discard changes?". Back again keeps the text.
- [ ] **L12** A workspace with a long Telugu name shows its name on a second device.

New with the hunt of 25 December:

- [ ] **A1** Change from Wi-Fi to mobile data while the Google sign-in page is open. The sign-in still ends well.
- [ ] **A3** "Download" of a file in a table column puts it into Downloads.
- [ ] **H6** Snooze a habit alarm a few minutes before midnight. It rings once more after midnight.
- [ ] Update from Tessera Atlas 1.0.2 to 1.1.0 over the installed app: notes, todos and the Google sign-in are still there.

Still open:

- [ ] **#492** The start page stays below the status bar. The layout was fixed on 20 December (`7d5724db2d`) and not looked at on a screen since.
- [ ] The notification of a todo goes away when the todo is completed on the computer.
- [ ] Focus timer: a restart of the phone in the middle.
- [ ] Alerts refused twice: "Allow Alerts" opens the settings page of the app.
- [ ] Two Google accounts: each has its own todos and workspaces. Signing in to the second never uploads data of the first.
- [ ] Sync on mobile data and on Wi-Fi, also with a file over 5 MB.
- [ ] A journal of the same day on two devices.
- [ ] Android 8, the lowest version: the app starts. The native library is built for it and needs no function that Android 8 lacks (read from the file, not tried).

New with the sweep of 28 December. Its fixes are the commits from `2a51eeeb79` to `04f4f7be0a`, and [Atlas tests](https://github.com/sairamg8/atlas-wiki/actions/runs/52278672687) passed with them:

- [ ] Swipe the sheets of Todos down by their handle and by their title.
- [ ] "Download Attachment" of a todo opens "Save as", also for a PDF.
- [ ] Snooze a habit twice after midnight. It rings again.
- [ ] Change the days of a habit on one offline device and its times on another. Both stay after the sync.

## To check on the computer

- [ ] Todos after the style fixes of 28 December: checkboxes can be seen, long words stay in their box, long menus scroll. No test looks at these.
- [ ] Import from OneNote. There was no file to try it with.
- [ ] **E12** Google sign-in and `atlas-wiki://` links in the installed rpm and deb. See also [checks for the AppImage, tar.gz and Windows installer](RELEASING.md#manual-package-checks).
- [ ] **L10** Two tabs with two workspaces: Done on a habit alarm in one tab ticks the habit in the other one at once.
- [ ] **E1** Start Atlas while the keyring is locked, for example with automatic login. A message says so, and after unlocking and a restart Drive works without a new sign-in.
- [ ] **E5**, **E9**, **E10** The window that offers a restart when the helper process ended, Ctrl+W without a tray icon, a middle click on the last tab.

## Limits we accept

They cost more to change than they hurt. Reopen one if it bothers you.

- **Languages:** the focus is English. Faults of other languages and of right-to-left layout are not looked for and not fixed for now (decision of 25 December). What was fixed before stays.

- **Old damage is not repaired:** pages that turned into canvases (C3), Trash rows that were doubled (W3), notes that an earlier account switch left different until their next edit (D1, D2). A workspace deleted with an older version comes back once (W2).
- **D4** A half-finished upload of a todo's file starts again after a restart of the app. A file in a doc goes on.
- **F1** If two tabs save within about 100 ms, the last one wins.
- **W1** Files of a deleted table column stay "in use", because AFFiNE keeps the cells in the doc.
- **#496** A device takes over Drive's time only when it syncs. Edits made with a wrong clock that was set right before the sync keep the wrong time.
- **N3** A loop of empty canvas folders shows in Folders.
- **D13** Both devices need the current version. A file that is also used by a duplicated note can be removed by a waiting delete.
- **A7** Alarms and reminders on Android need WebView 83 (2020) or newer.
- **L1** A todo that repeats monthly gets 30 dates, so it ends after 30 months without Atlas. If the clock of the computer was far ahead while Atlas ran, its reminders come back only after a restart of Atlas (read in the code, not tried).
- **L2** A time that is added to a habit on a finished day starts tomorrow.
- **Habit schedules:** days and times from two offline devices both stay only when both have this version. If a schedule is changed on a new version and later that day on an older one, the first change stays.
- **L11** The ticks of habits that were deleted before this fix stay in the database. So does a single tick that another device makes offline after the deletion.
- **L13** With a full localStorage, a press on a habit of a workspace that is not open is lost if the app is closed before that workspace is opened.
- **Large imports:** an archive above 256 MB is read by the native reader, which keeps less than the usual one (formulas, tables and lists get simpler).
- **HTML import** takes single `.html` files. An export of a doc with pictures is a zip, and that one can only be read as Markdown, snapshot or backup.
- **Notion callouts** arrive as quotes.
- **Diagrams on Android** come from the native renderer: the name of the main branch in a Git graph is dark on blue there.
- **Closing right after a large import** takes up to 10 seconds, the longest that Atlas waits for Google Drive. The rest goes there after the next start.
- **Canvas snapshots** do not say that they are canvases. The import takes a doc without a note that a page shows as a canvas, so a canvas with a note copied from a page comes back as a page.

## Drive sync, measured on 29 December

The real desktop app on two devices, with a simulated Google Drive that takes 150 ms for each answer. Large files on a line of 8 Mbit/s.

| What                                                                        | Before                             | Now                          |
| --------------------------------------------------------------------------- | ---------------------------------- | ---------------------------- |
| Text or a todo written less than a second before the app closes             | in Drive only after the next start | in Drive before the app ends |
| A todo written while a 10 MB file of another todo travels                   | on the other device after 31.5 s   | after 1.5 s                  |
| 20 MB file in a doc, app stopped hard after 12 MB: sent again after a start | 20 MB                              | 8 MB                         |
| A todo with Todos open on both devices                                      | median 3.6 s, slowest 5.3 s        | median 2.6 s, slowest 3.3 s  |
| Text in a doc that is open on both devices                                  | median 1.7 s, slowest 2.5 s        | the same                     |

## Verified on December 27

- **SH3 Offline** Unknown documents waited indefinitely for Drive. [Missing and deleted links](https://github.com/sairamg8/atlas-affine/actions/runs/52075824725/job/161020872120) now offer a way back offline, with a fresh check when connectivity returns.

- **SH3 Offline** The worker refreshed Drive before returning a queued deletion. [The offline delete completed](https://github.com/sairamg8/atlas-affine/actions/runs/52074295484/job/161015989442) after skipping that refresh, allowing the caller to persist the pending deletion.

- **SH1 Full** Workspace creation silently ignored refused workspace list writes and showed an empty disk error. [Both quota checks](https://github.com/sairamg8/atlas-affine/actions/runs/52071311144/job/161006557978) now show the storage error, preserve the name and reopen the workspace after retry.

- **SH2 Restart** The web onboarding route led to an Electron-only screen with no working exit. [CI confirmed](https://github.com/sairamg8/atlas-affine/actions/runs/52067321871/job/160993853583) that it returned to the workspace and preserved the first note.
- **HA2 Width** The day list passed at 390 × 400 with reminders off for the layout fixtures. HA8 tested active reminders separately. The earlier Water overlay was not reproduced with this setup.

- **SH2 and DO24 Restart** [Reloading with unsaved edits](https://github.com/sairamg8/atlas-affine/actions/runs/52065709226/job/160988711786) now warns before leaving. Cancelling keeps the writer alive. The first note and journal survived the second reload.

- **CA23 Width** Template tabs were clipped. [All six sizes passed](https://github.com/sairamg8/atlas-affine/actions/runs/52058146077/job/160964667030), including paging to Templates on narrow toolbars.

- **DO18 Two** Interleaved edits could leave search text inside another device’s words. Both devices kept both words and both links in [eight concurrent trials](https://github.com/sairamg8/atlas-affine/actions/runs/52056749922/job/160960236827).

## Fixed on December 26

[Browser and unit checks](https://github.com/sairamg8/atlas-affine/actions/runs/51921106962) passed for the following fixes. DO18 passed four trials here but failed again in the next run.

- **SY1 Mouse** Copy code reported success before the clipboard accepted the code, even on refusal.
- **TO3 Text** Pasting a title longer than 240 characters silently cut it short.
- **TO41** Two reminders due together replaced the first message and its Snooze action.
- **TO42** A reminder appeared without saying that browser notifications were denied.

[Follow-up browser checks](https://github.com/sairamg8/atlas-affine/actions/runs/51954455395) passed for two more fixes.

- **HA9 Keys** Closing the new habit form lost keyboard focus.
- **TO3 and TO4 Width** The bottom navigation covered Quick Add and priority controls at 390 × 400.

[Browser and unit checks](https://github.com/sairamg8/atlas-affine/actions/runs/51955888716) passed for these cases.

- **TO5 Width** Create covers Start focus on a task at 390 × 844.
- **ED29 Keys** Ctrl+Shift+Z does nothing while CapsLock is on.
- **SH9 Width** The sidebar stays closed after the window was narrower than 768 and is wide again.
- **SH33 Two** The template settings are saved as one value, so two devices that change two settings may lose one.
- **CA5, CA7 Keys** "Move to folder" in the menu of a canvas folder: the arrow keys and Enter did not move the folder.

[Full storage and undo regressions](https://github.com/sairamg8/atlas-affine/actions/runs/51957465449) passed.

- **SH36 Full** The persistent save warning blocked dialog controls on a short screen.
- **CA26 Mouse** Deleting a new mind map immediately also undid its creation in a single undo step.

## Fixed in the check of the features, 30 December

The worst ones. Each row has a test. Changes that only concern words, looks or removed filters have none. The commits after `1200df8` have the details.

| Where         | What went wrong                                                                                                                                                       | How bad |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Storage, sync | The lock for a note or a file let several in at once, and one that asked in that moment waited for ever: the fourth copy of a picture stayed empty, a note could hang | high    |
| Import        | A file that a note links to (Markdown, Notion, Obsidian, Bear) was only an unused file in the storage, and the link led nowhere                                       | high    |
| Import, paste | Code, tables and formulas in a quote or a callout, and pictures in a quote, a list or a table were dropped. So were `<img>`, `<video>` and links like `[text][1]`     | high    |
| Import        | The desktop app dropped formulas, tables, lists and links of Notion, Markdown, Obsidian and Bear files                                                                | high    |
| Android       | Saving over a longer file left the end of the old one behind it                                                                                                       | high    |
| Workspaces    | A deleted workspace came back or stayed on other devices for a while                                                                                                  | medium  |
| Diagrams      | With the renderer of Android the words were cut off, and in the dark theme they could not be read. Own colours could not be read in either                            | medium  |
| Typst         | Black words on black in the dark theme, and a page far too high                                                                                                       | medium  |
| Todos         | A double click completed two todos, "Synced from Cloud" showed up without a reason, an edit counted late                                                              | medium  |
| Search        | The page with exactly the typed title was not on top                                                                                                                  | medium  |
| Journals      | A day that was started on two devices hid one of the two. With a template the cursor was before the first word                                                        | medium  |
| Export        | Markdown and HTML left out files, equations and the icon of a callout                                                                                                 | medium  |
| Menus         | A page made from a menu lost the cursor in its title                                                                                                                  | low     |

## Fixed in the sweep of the upgrade and downgrade pipelines

On `sweep/updates`, with the real AFFiNE versions v0.27.5-beta.3 to v0.27.6-beta.0 in a throwaway copy. Each line has a test that fails on the old code. High: an upgrade or downgrade is impossible.

| Row | What went wrong                                                                                                                                                           | How bad |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| DE5 | A merged version that does not build could not be left: "Downgrade" was grey, the script refused each other version, and a commit that repairs the build was refused too  | high    |
| DE4 | AFFiNE's generated Android files have spaces at line ends. Each version that changes them stopped with "Stopped unexpectedly (exit 2)"                                    | high    |
| DE4 | AFFiNE changes the version of its own crates almost every month, on the line next to a crate that Atlas removed: each time a conflict in `Cargo.toml` for a person        | medium  |
| DE4 | The panel named "shared native references" as the reason and listed no file, when the reason was a conflict                                                               | medium  |
| DE4 | A run that stopped early listed the conflicts of the run before it                                                                                                        | medium  |
| DE4 | "Upgrade" or "Downgrade" while Atlas looked for versions did nothing and said nothing. Git's own cleanup after the look kept the lock for minutes more                    | medium  |
| DE4 | After a commit on `atlas` the offer stayed, and "Upgrade now" did nothing in the app                                                                                      | medium  |
| DE4 | A release with the same commit as its last beta (v0.27.5 and v0.27.5-beta.11) was announced as new, and "Upgrade" only said "Already up to date", at each start           | medium  |
| DE4 | A changed script or licence in AFFiNE's `package.json` stopped with "Stopped unexpectedly" and no reason                                                                  | low     |
| DE4 | After a power cut the scratch copy stayed for ever, with gigabytes of packages                                                                                            | medium  |
| DE4 | The connection broke after GitHub had published the release: each retry failed, and the app said for ever "Merged but not published". The same after a release by hand    | medium  |
| DE4 | "Earlier checks" left one out while a check ran and after a power cut                                                                                                     | low     |
| DE5 | From a canary commit back to the release before it: called "Upgrade" (only by hand, the app never takes canary)                                                           | low     |
| DE5 | Each of the five versions before v0.27.5 (beta.6 to beta.10) stopped on the same conflict: a line of Atlas stood next to a line that AFFiNE changed in `range-binding.ts` | medium  |
| DE3 | With a full disk, or a package with a wrong checksum, the app downloaded the whole update again every ten minutes, on a phone also with mobile data                       | high    |
| DE3 | A download that was cut off only said `net::ERR_CONTENT_LENGTH_MISMATCH`, a full disk only `ENOSPC`, and a missing `pkexec` only "Install failed: 1"                      | low     |
| DE3 | A newer release that came out during the download: "No release is published yet", and no new try for six hours                                                            | low     |
| DE3 | A sign-in page of a Wi-Fi in place of the release only said `Unexpected token '<'…`; on Android, a package that was replaced meanwhile said "No release is published yet" | low     |
| DE4 | On a bad line "Upgrade" and "Upgrade now" waited for a running look without showing it, and a second press on another version was lost                                    | low     |

## Fixed in the complete sweep

On `sweep/complete`. Each line has a test that fails on the old code.

| Row                   | What went wrong                                                                                                                                                      | How bad |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| DE4                   | v0.27.6-beta.0 stopped on a conflict in the two sync files: lines of Atlas stood next to lines that AFFiNE changed                                                   | high    |
| DE4                   | An AFFiNE version that changes a package of its server stopped on a conflict in `yarn.lock`                                                                          | medium  |
| DE4, SY20             | From 0.27.6 on AFFiNE waits up to five minutes after each failed upload: files added without a network reached Drive late                                            | medium  |
| DE4                   | A folder that AFFiNE renames could take a file of Atlas along without a word, and a merge without a conflict could drop one of our screens. Both stop the update now | medium  |
| SH31                  | About showed 0.27.5 for ever: not the version of Atlas, and after an upgrade not the AFFiNE it had                                                                   | medium  |
| SY5, SY38             | A damaged backup file left a workspace that could not be opened                                                                                                      | high    |
| SY34                  | The backup of a workspace has no todos, and nothing said so. Settings, Todos, Backup saves and loads them now. The start page opens a backup                         | high    |
| SH38                  | A long menu in a low window ran out of it, without scrolling                                                                                                         | medium  |
| SH24, SH25, SH30 Keys | Tab reached the switches without showing it; the canvas preview in the editor settings took the focus                                                                | low     |

## Fixed in the sweep of 29 December

Second pass over two devices, Todos and Habits, on `sweep/dec29`. Each line has a test that fails on the old code. High: data can be lost.

| Row                  | What went wrong                                                                                                                                                                                                  | How bad |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| HA19                 | Days of a habit changed on one device and its times on another, for different days (one was finished for today, or was offline since yesterday): from the later day on, one of the two changes was gone for good | high    |
| TO16 Two             | One device ticks a subtask, the other one changes its text: one of the two was lost                                                                                                                              | high    |
| HA19                 | A snooze on one device was lost when the other one moved that time of the habit: it did not ring again                                                                                                           | medium  |
| TO28 Two             | One device deletes the todo of a whiteboard, the other one draws on it later: the board kept its link to the deleted todo                                                                                        | low     |
| HA6 Keys             | After "Cancel" or Escape in a question such as "Delete habit?" the keyboard focus was gone, in the whole app; after "Keep editing" typed text went nowhere                                                       | medium  |
| SH5 Keys             | Tab reached the workspace button of the sidebar without showing it                                                                                                                                               | low     |
| TO10, SH20           | Ctrl+K in Todos opened two windows on top of each other: "Jump or Run" and the search of the app                                                                                                                 | medium  |
| TO9, TO10, TO28 Keys | After "Jump or Run", "New board", "New todo group" and the other windows of Todos the keyboard focus was gone                                                                                                    | medium  |
| TO28 Keys            | Enter in the title of "New board" did nothing                                                                                                                                                                    | low     |
| TO16 Keys            | A subtask with its text deleted stayed as an empty line and counted                                                                                                                                              | low     |
| TO18 Keys            | Enter on "Remove" of a file opened its preview instead                                                                                                                                                           | low     |
| TO27 Keys            | Tab to a card outside the window pushed the whole Desk away, with its bars, until the tab was opened again                                                                                                       | medium  |
| TO27 Mouse           | "▶ 25m" on a Desk card started the timer and opened the todo as well                                                                                                                                             | medium  |
| TO27, TO30 Keys      | The cards of Desk and River could not be opened with the keyboard                                                                                                                                                | low     |
| TO1, TO9 Text        | A long group name pushed its count and arrow out of the window, and over the edge of the menu                                                                                                                    | low     |
| TO19 Text            | A long label of a link pushed "Unlink" out of the editor                                                                                                                                                         | low     |
| TO9 Light            | The count of the active line in the group menu was hard to read                                                                                                                                                  | low     |
| TO25                 | "Cancel" of the auto-start closed its own answer "Auto-start cancelled"                                                                                                                                          | low     |
| TO31 Text            | A long name of an own sound file ran out of Settings                                                                                                                                                             | low     |
| TO34 Keys            | In the preview of a file Tab went through the editor behind it                                                                                                                                                   | low     |
| TO17 Mouse           | "gar" typed and #garden picked added both "gar" and "garden"                                                                                                                                                     | low     |
| TO9 Two              | Two devices change different things of one Todos workspace, such as its name and its colour: one was lost                                                                                                        | medium  |
| TO27 Two             | The same for an area and a tab of the Desk: the new name was lost when the other device moved it                                                                                                                 | medium  |
| SY26                 | The clock of a device was corrected for todos only: with a wrong clock an older change of a whiteboard or a link between todos won, so a deleted board could come back                                           | medium  |

## Fixed in the complete sweep

Found with the [checklist](sweep/README.md) since 25 December. High: data can be lost or the app cannot be used.

| Row          | What went wrong                                                                                                                                          | How bad |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| SY10         | Two devices change one database: cells, options, columns or views of one side were lost                                                                  | high    |
| SY14         | Tags made or changed on two devices at the same time: those of one device were lost                                                                      | high    |
| SY11         | Two devices upload todos in the same second: the edit of the first one was lost                                                                          | high    |
| SY1 Full     | A full localStorage (about 5 MB, mostly todos) replaced every page with an error                                                                         | high    |
| ED11 Full    | A picture added with a full disk and without Drive was lost, and no message said so                                                                      | high    |
| TO12 Two     | Two devices upload in the same second: the older edit of a todo was lost if both changed that todo                                                       | high    |
| TO28 Two     | A whiteboard open on two devices never showed the other one's shapes, and both uploaded without end                                                      | high    |
| DO7 Two      | Two devices make or change collections at the same time: those of one device were lost, copied, or came back after a delete                              | high    |
| SY12         | A doc deleted for good on another device stayed open and took text that was lost                                                                         | medium  |
| SY28         | A picture deleted by hand on Drive was never uploaded again, a new device showed "Image not found"                                                       | medium  |
| ED11 Two     | A picture that another device added came only after a restart, or showed "not found" until a reload                                                      | medium  |
| ED13 Mouse   | "/" and "Link": Enter after a typed address made a new doc with that name, no link                                                                       | medium  |
| ED6 Mouse    | A typed mail address became a link to a website; a full stop after an address was part of the link                                                       | medium  |
| TO10 Keys    | Enter and the arrow keys did nothing in "Jump or Run"                                                                                                    | medium  |
| TO21 Two     | One focus stopped on two devices was counted twice in the logged time                                                                                    | medium  |
| TO33 Full    | With a full localStorage "Auto-carry forward" went back to its old value after a restart                                                                 | medium  |
| CA19 Keys    | After placing a mind map the keys did nothing until the next click: Escape, Delete, Undo and all tool keys                                               | medium  |
| CA31 Mouse   | On a canvas a menu of the header closed as soon as the mouse left it for a moment, so "Export to Snapshot" could not be reached                          | medium  |
| DO8 Mouse    | The dialog of a collection forgot the chosen docs after a look at "Rules", or when another device changed the collection                                 | medium  |
| DO16 Keys    | In the tag editor, typing a name and Enter did nothing                                                                                                   | medium  |
| DO6 Mouse    | "Save" with the list of values still open saved the collection without its filter                                                                        | medium  |
| SY22         | A damaged file on Drive was shown as "invalid_binary"                                                                                                    | low     |
| SY1 Keys     | Tab moved through many buttons without showing where it was                                                                                              | low     |
| SY3 Offline  | A file deleted offline stayed on Drive until the next start                                                                                              | low     |
| SY3 Keys     | Tab moved over checkboxes without showing where it was, and a disabled one could be ticked                                                               | low     |
| SY25         | The message about a full disk ended with "Unknown error"                                                                                                 | low     |
| ED18 Keys    | Enter in the title of a database row added an empty line; every other column confirms                                                                    | low     |
| ED23 Text    | The page of a new database row showed an empty gap where the title goes                                                                                  | low     |
| ED6 Text     | The link of a typed "www.b.dev" pointed to nowhere in an exported page                                                                                   | low     |
| ED36 Full    | The message about a full disk came up to 12 seconds late                                                                                                 | low     |
| ED24 Text    | The search window showed extra letters in a result with a word that appears twice                                                                        | low     |
| CA23 Text    | Words of a template broke in the middle ("Wh-o") when the font was a little wider on this computer                                                       | low     |
| CA23 Keys    | Escape did not close the template window                                                                                                                 | low     |
| CA27 Restart | The position on a canvas was lost when the page or the app closed with the canvas open                                                                   | low     |
| DO25 Two     | The journal panel still listed and counted docs that were already in Trash, and missed new changes                                                       | low     |
| DO18 Mouse   | "Mention Members" with a spinner flashed in every "@" search                                                                                             | low     |
| DO6 Text     | The button of the filter bar said "save" instead of "Save"                                                                                               | low     |
| DO26 Two     | An open journals page kept saying "No journal for this day" after that journal arrived from another device; in a split view the wrong half could open it | low     |
| DO22 Two     | The page of an attachment did not notice that another device renamed or deleted the file                                                                 | low     |

## Fixed on 24 December, after the hunts

| What went wrong                                                                                           | Commit                                                                          |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| All findings of the cloud hunt: X1 to X14                                                                 | see below                                                                       |
| A2 and the low findings of 23 December                                                                    | see below                                                                       |
| #566 Links to Todos, Journals, Home and Settings were read as links to a doc                              | `a23fbec661`                                                                    |
| #565 A red test waited for a request to an AFFiNE server that Atlas never sends                           | `0363b53921`                                                                    |
| Export in split view took the left side, whichever side asked                                             | `abc4ac62e1`                                                                    |
| Ctrl+Shift+O with a closed sidebar opened the workspace menu outside the window                           | `a3cce6f31d`                                                                    |
| The snapshot of a canvas came back as a page                                                              | `77e66953e2`                                                                    |
| A workspace renamed offline kept its old name on Drive                                                    | `aca7e8b720`                                                                    |
| With several Todos tabs each one rang, and the silence button stopped only its own                        | `d71a0dc548`                                                                    |
| A snoozed reminder on Android moved with the time zone                                                    | `b387e44d5b`                                                                    |
| D3 An unused file deleted while signed out of Google came back                                            | `ba8a1505d9`                                                                    |
| A4 A button on the focus notification, pressed before the todos were loaded, was lost                     | `74569a5bb6`                                                                    |
| Aligning selected blocks reported failure although it worked, so the key went to other handlers too       | `52c94e9562`                                                                    |
| #496 A device with a wrong clock won with its older text when two devices edited the same field of a todo | `494a5bb82f`                                                                    |
| D6 A note that could not be downloaded restarted the sync of its whole workspace again and again          | `7cc50d7b0a`                                                                    |
| T8 to T17 Snooze on an old Android notification of a completed todo rang once more                        | `bc940a753e`                                                                    |
| T8 to T17 A carried "ring until done" todo rang as soon as Atlas opened after a day without it            | `bc940a753e`                                                                    |
| F5 Complete on the Android focus notification did not start the next task                                 | `bc940a753e`                                                                    |
| F3 Time up on one day, more time on the next: all minutes counted for the first day                       | `bc940a753e`                                                                    |
| N1, N4 A copied address with `                                                                            | ` got a backslash, and a heading or list item selected as a block lost its mark | `24eea606c9` |

Commits of the takeover from the cloud branch:

| Commit       | Findings                                   |
| ------------ | ------------------------------------------ |
| `250e9e9981` | X1, X2, X3, X4, X13: data loss             |
| `bea52ea687` | D10                                        |
| `de4861eaa1` | X5, X6                                     |
| `fd32e07df4` | X14                                        |
| `2bd44b1718` | X7, smaller apps                           |
| `5406b60814` | X8, X9, X10, X11, X12                      |
| `32bd8ac7d7` | E5, E6, E7, E8, E10, E11, E12, U2, U3, A10 |
| `32d3641c83` | A2, A8, A9, A11, A12, A13, A14             |
| `7c21bb8585` | D9, D11, E9                                |
| `82b3e6515d` | C8, C9, C10                                |
