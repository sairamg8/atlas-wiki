# Bug hunt of 25 December 2026

Branch `atlas-wiki`, cut from `atlas` at `afa6e09952`. Eight parts of the app were searched one after another, each with its own report in [reports/](reports/). Faults of layout and look (CSS) counted as much as faults of logic.

**87 findings: 3 high, 33 medium, 51 low. 33 of them are CSS. All are fixed.** Two were found twice (N7 is S3, G7 is S9), so there are 85 different bugs. Four more came up while testing updates and downgrades, also fixed: [see below](#found-while-testing-updates).

The IDs are new in this hunt. A finding of an older hunt with the same ID is another bug.

## All findings

### Todos and focus

| ID  | Severity | Kind  | What went wrong                                                            | Commit       |
| --- | -------- | ----- | -------------------------------------------------------------------------- | ------------ |
| T1  | high     | logic | Links chosen in a new todo are not saved                                   | `12ee9840d9` |
| T2  | medium   | CSS   | The top bar of Todos overlaps itself in a normal window                    | `8abb434a43` |
| T3  | medium   | logic | Typing a new due date in the editor switches the repeat off without a word | `8abb434a43` |
| T4  | medium   | logic | "Cancel" for the auto-started next task is gone after 4 of 10 seconds      | `8abb434a43` |
| T5  | medium   | logic | Clearing the due date leaves a time and a bell that never rings            | `8abb434a43` |
| T6  | low      | logic | The number of open todos in the header leaves out todos without a date     | `8abb434a43` |
| T7  | low      | logic | Midnight changes the date and the repeat of a todo that is being typed     | `8abb434a43` |
| T8  | low      | logic | Escape on the focus controls also closes the todo editor                   | `8abb434a43` |
| T9  | low      | logic | With two Todos tabs open, the end of a break sounds in both                | `8abb434a43` |
| T10 | low      | CSS   | "+ Connect card…" runs out of the editor                                   | `8abb434a43` |
| T11 | low      | CSS   | "Show Controls (H)" covers "Create todo" and the search button             | `8abb434a43` |
| T12 | low      | CSS   | Hints in the text fields are almost invisible                              | `8abb434a43` |

### Habits

| ID  | Severity | Kind  | What went wrong                                                                             | Commit       |
| --- | -------- | ----- | ------------------------------------------------------------------------------------------- | ------------ |
| H1  | medium   | logic | A tick on the day a habit was made cannot be put back after one wrong press                 | `f2cd9322ad` |
| H2  | low      | CSS   | "Not scheduled: ..." with a long name makes the whole page scroll sideways                  | `f2cd9322ad` |
| H3  | low      | CSS   | "Delete ...?" with a long name runs out of the dialog                                       | `e462b479f9` |
| H4  | low      | CSS   | The week table scrolls sideways by a few pixels in a pane 720 to 740 px wide                | `f2cd9322ad` |
| H5  | medium   | CSS   | The habit alarm (and every notification) is cut off at the right edge below 600 px          | `f2cd9322ad` |
| H6  | low      | logic | "Snooze 10 min" shortly before midnight never rings when "Ring again" is on                 | `f2cd9322ad` |
| H7  | low      | logic | After a flight to the west the first day of a habit becomes "missed" and its streak is lost | `f2cd9322ad` |
| H8  | low      | CSS   | Keyboard focus is invisible in the day list and on parts of the form                        | `f2cd9322ad` |
| H9  | low      | CSS   | The year map shows January instead of today after the pane gets narrower                    | `f2cd9322ad` |

### Canvas, folders and Trash

| ID  | Severity | Kind  | What went wrong                                                                                    | Commit       |
| --- | -------- | ----- | -------------------------------------------------------------------------------------------------- | ------------ |
| C1  | medium   | logic | Trash has no Restore and no Delete button until a doc was opened once                              | `e462b479f9` |
| C2  | medium   | CSS   | On phones up to about 400 px the buttons of canvas and doc rows are cut off, in Trash also Restore | `e462b479f9` |
| C3  | medium   | CSS   | On a phone a folder in Trash shows no name at all                                                  | `e462b479f9` |
| C4  | low      | logic | Restoring a folder pulls a canvas out of the folder it was moved to in the meantime                | `e462b479f9` |
| C5  | medium   | CSS   | "Move to folder" leaves the left edge of a phone screen, so folder names are cut                   | `e462b479f9` |
| C6  | low      | CSS   | A long folder name without spaces runs out of the delete dialog                                    | `e462b479f9` |
| C7  | high     | CSS   | Trash does not scroll: with many folders the rest of the page cannot be reached                    | `e462b479f9` |
| C8  | low      | logic | A double click on Restore in Trash also restores the next folder                                   | `e462b479f9` |
| C9  | low      | logic | A double click on "New canvas" makes two canvases                                                  | `e462b479f9` |
| C10 | low      | CSS   | In the sidebar, names of canvas folders shrink to nothing from the eighth level on                 | `e462b479f9` |
| C11 | low      | CSS   | A long folder name disappears from the path of an open canvas with a long title                    | `e462b479f9` |

### Notes, journals and search

| ID  | Severity | Kind  | What went wrong                                                                                       | Commit       |
| --- | -------- | ----- | ----------------------------------------------------------------------------------------------------- | ------------ |
| N1  | medium   | CSS   | The "..." button of every row in All docs is cut off on a phone                                       | `e462b479f9` |
| N2  | low      | logic | "Today" stays on yesterday's journal after midnight                                                   | `47e33b2c6e` |
| N3  | medium   | CSS   | One wide table makes the whole doc wider than its pane, so all text is cut at the right edge          | `de5ad2511f` |
| N4  | medium   | logic | A Markdown line break is dropped and glues two words together                                         | `de5ad2511f` |
| N5  | medium   | logic | Pasting Markdown text loses nested lists and breaks indented code, also for text copied from this app | `de5ad2511f` |
| N6  | low      | logic | Export to HTML writes the title without escaping                                                      | `de5ad2511f` |
| N7  | low      | CSS   | Quick search: the last results cannot be reached in a short window                                    | `84c928c862` |
| N8  | low      | logic | Enter does nothing in "Save as new collection" and every other small name dialog                      | `84c928c862` |
| N9  | low      | logic | A double click on "New doc" of the Home page makes two docs                                           | `e462b479f9` |
| N10 | high     | logic | After pasting a link to a doc, everything typed next is lost                                          | `a9709ff159` |

### Google Drive, workspaces and backup

| ID  | Severity | Kind  | What went wrong                                                                                                         | Commit       |
| --- | -------- | ----- | ----------------------------------------------------------------------------------------------------------------------- | ------------ |
| G1  | medium   | logic | The Drive folder is trashed by hand: Atlas makes a new empty one, does not upload the notes again and says "Up to date" | `317b32f8f9` |
| G2  | medium   | logic | A phone deletes its unsynced offline edits for good when the workspace was deleted on another device                    | `a42c462f8b` |
| G3  | medium   | logic | The workspace switcher cannot be used with the keyboard                                                                 | `84c928c862` |
| G4  | low      | logic | Archived workspaces: the list is empty after the last item of page 2 is deleted                                         | `a42c462f8b` |
| G5  | low      | logic | Archived workspaces: a failed "Enable local workspace" spins for ever and shows no error                                | `a42c462f8b` |
| G6  | low      | CSS   | Archived workspaces: date and menu button are cut off when the window is 800 px wide or less                            | `a42c462f8b` |
| G7  | low      | logic | Enter does nothing in the "Name your workspace" dialog                                                                  | `84c928c862` |
| G8  | low      | logic | Large transfers in a workspace that is not open are stopped after 3 minutes                                             | `a42c462f8b` |
| G9  | low      | logic | A full Drive or a refused request shows raw JSON from Google                                                            | `a42c462f8b` |
| G10 | low      | logic | After a double Drive folder was merged, two devices can keep separate todo files until a restart                        | `a42c462f8b` |
| G11 | low      | CSS   | A long Arabic workspace name loses its beginning instead of its end                                                     | `84c928c862` |

### Sidebar, settings and dialogs

| ID  | Severity | Kind  | What went wrong                                                                          | Commit       |
| --- | -------- | ----- | ---------------------------------------------------------------------------------------- | ------------ |
| S1  | medium   | logic | A doc that was deleted for good opens as a blank page                                    | `84c928c862` |
| S2  | medium   | CSS   | In a low window the lower half of the sidebar cannot be reached                          | `84c928c862` |
| S3  | medium   | CSS   | Quick search runs out of the bottom of a low window                                      | `84c928c862` |
| S4  | medium   | logic | A workspace whose name has a space at the end cannot be deleted by typing the name shown | `84c928c862` |
| S5  | medium   | logic | The delete dialog stays armed after Cancel                                               | `84c928c862` |
| S6  | medium   | CSS   | On a phone in Arabic, Persian or Urdu the sidebar opens outside the window               | `84c928c862` |
| S7  | medium   | CSS   | "New doc" lies under the right sidebar button at 769 to about 810 px                     | `84c928c862` |
| S8  | low      | logic | A workspace can be renamed to nothing                                                    | `84c928c862` |
| S9  | low      | logic | Enter does nothing in the dialog "Name your workspace"                                   | `84c928c862` |
| S10 | low      | logic | Settings pages cannot be chosen with the keyboard                                        | `84c928c862` |
| S11 | low      | logic | "What's new" in quick search opens the release notes of AFFiNE                           | `8403004bf4` |
| S12 | low      | logic | A failed create or delete of a workspace hides the reason                                | `84c928c862` |
| S13 | low      | CSS   | Import: the names of the formats are cut at 390 px                                       | `84c928c862` |
| S14 | low      | CSS   | Switches that are on have no knob in Arabic, Persian and Urdu                            | `84c928c862` |

### Linux desktop app

| ID  | Severity | Kind  | What went wrong                                                                                                           | Commit       |
| --- | -------- | ----- | ------------------------------------------------------------------------------------------------------------------------- | ------------ |
| E1  | medium   | logic | A keyring that does not open at start signs Google Drive out without a word, and Drive stays off until Atlas is restarted | `fde9fc57da` |
| E2  | medium   | logic | A settings file that cannot be read is replaced by an empty one at once                                                   | `fde9fc57da` |
| E3  | medium   | logic | "Close other tabs" leaves the closed page on the screen, and the closed tabs keep running until Atlas is restarted        | `fde9fc57da` |
| E4  | medium   | logic | One failed update check waits six hours, and the check does not use the system's network settings                         | `fde9fc57da` |
| E5  | medium   | logic | If the helper process ends, nothing is saved any more and Atlas does not say so                                           | `fde9fc57da` |
| E6  | low      | logic | "Refresh tab" reloads the tab on screen instead of the one that was clicked                                               | `fde9fc57da` |
| E7  | low      | logic | A password prompt that nobody answers for 10 minutes becomes "Install failed: 1"                                          | `fde9fc57da` |
| E8  | low      | logic | An older Atlas does not start with the profile of a newer one                                                             | `fde9fc57da` |
| E9  | low      | logic | Ctrl+W on the quote screen makes the window vanish, also when there is no tray icon                                       | `fde9fc57da` |
| E10 | low      | logic | A middle click does not close the last tab, although its X does                                                           | `fde9fc57da` |
| E11 | low      | CSS   | With a closed sidebar, every start and every new tab first shows an open sidebar                                          | `fde9fc57da` |
| E12 | low      | CSS   | Dark theme: the window opens white at every start                                                                         | `fde9fc57da` |

### Android

| ID  | Severity | Kind  | What went wrong                                                                         | Commit       |
| --- | -------- | ----- | --------------------------------------------------------------------------------------- | ------------ |
| A1  | medium   | logic | One lost answer from Google ends the sign-in on Android                                 | `05d3d8f7bb` |
| A2  | medium   | logic | "Print" does nothing on Android                                                         | `05d3d8f7bb` |
| A3  | medium   | logic | "Download" of a file in a table column does nothing on Android                          | `05d3d8f7bb` |
| A4  | medium   | CSS   | Clock and battery are unreadable when the colour mode of Atlas differs from the phone's | `05d3d8f7bb` |
| A5  | low      | logic | Back does not close the panel on the right                                              | `05d3d8f7bb` |
| A6  | low      | logic | "Open in new tab" restarts Atlas on Android                                             | `05d3d8f7bb` |
| A7  | low      | CSS   | The Export menu of a doc leaves the left edge of a phone                                | `e462b479f9` |
| A8  | low      | CSS   | With larger system text the "Tags" link in the header of All docs disappears            | `05d3d8f7bb` |

## Found while testing updates

| ID  | Severity | Kind  | What went wrong                                                                               | Commit       |
| --- | -------- | ----- | --------------------------------------------------------------------------------------------- | ------------ |
| U1  | medium   | logic | Data saved by a newer version: the app shows grey bars forever and does not say why           | `db28e42cbe` |
| U2  | medium   | logic | An AFFiNE version that was taken back out stays out of every later update, without a word     | `2002a0e915` |
| U3  | low      | logic | An AFFiNE version that changes `Cargo.lock` stops the update                                  | `5a66943ac9` |
| U4  | medium   | logic | The deb package of 1.0.2 ends every installation with an error and blocks its own replacement | `df4fa87238` |

More about updates and downgrades in [RENAME-AND-DOWNGRADE.md](../RENAME-AND-DOWNGRADE.md).

## Causes that are not obvious

- **N10** The cursor was set behind the pasted address, for example at place 75, and only then the address became a link of one character. The cursor stood behind the end of the text, and what was typed there was lost.
- **E1** Chromium asks the keyring of the system only once per start of the app. If it was locked at that moment, asking again gives the same answer until a restart. So the app keeps the sign-in and says "Unlock the keyring and start Atlas Wiki again" instead of signing out.
- **E4** The updater used Node's own network code, which knows nothing of the proxy settings of the system. It now goes through Chromium (`net-fetch.ts`). With `net.fetch` redirects cannot be checked one by one, so it uses `net.request`.
- **E12** The colour of the window comes from the theme of the last run, because the page that knows the theme is not loaded yet.
- **G1** The sync looks up which Drive folder its marks belong to only when it starts. A new folder that was made while it ran got the marks of the old one, so every note counted as uploaded.
- **A1** Any network error ended the sign-in, for example on the change from Wi-Fi to mobile data while the Google page was open.
- **A4** Capacitor paints the window in the theme of the phone, at the start and after every change of the settings. The page keeps clear of clock and navigation bar, so that colour is what shows behind them.

## How it was checked

- **In a real browser without a window (Chrome, light and dark, 360 to 1600 px):** the steps of each finding again, after the fix.
- **In a real Electron:** keyring, network code, colour of the first frame, a helper process that ends.
- **With the code of the main process outside Electron:** tabs, settings file, account.
- **New tests for CI:** wherever a finding can be tested without a screen.
- **Types, linter, formatter, names:** clean. Checking the names once more found two links that still went to AFFiNE's pages: "contact us through the community" on a doc that loads long, and "Download Client" of "Copy as image" on Android (`13a737c6bb`).

## Not checked

- **The new tests** have not run yet. They run in GitHub after the branch is pushed.
- **With the mouse in the installed desktop app:** the restart message (E5), Ctrl+W without a tray icon (E9), the middle click (E10), a real notification, the retry of the update check (E4), the settings page of archived workspaces (G4 to G6), split view, and the end of a break in two tabs (T9).
- **With a real Google account:** the Drive in all checks was a simulated one with the same answers.
- **On a real phone:** see the list in [KNOWN-BUGS.md](../KNOWN-BUGS.md#to-check-on-a-real-phone-with-a-real-google-account).
- **What no part of this hunt reached** is listed at the end of each report. The larger gaps: tablets, 100 and more docs or canvases, import of HTML and Notion files, two devices that edit at the same moment, and Android with full storage.

Two small things are left as they are: with system text at 160 % the "Tags" link in the header of All docs is still partly covered (A8 is fixed up to 130 %), and the arrow keys do not move between workspaces in the switcher (G3: Tab and Enter do).
