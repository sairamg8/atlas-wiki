# Sweep 8 · Linux desktop app

What the marks mean: [README](README.md). Use the packaged app on a hidden display. "installed" means the real rpm or deb on your computer.

## Install, start, end

| ID   | Do this                                             | This must happen                                              | Where     | State |
| ---- | --------------------------------------------------- | ------------------------------------------------------------- | --------- | ----- |
| DE1  | Install the rpm and the deb, open from the app menu | It starts, icon and name are right                            | installed | ☐     |
| DE2  | Update from the installed version to the next one   | Prompt, password, restart, data still there                   | installed | ☐     |
| DE3  | Refuse the password, no internet, cut-off download  | A clear message, the old version still works                  | desktop   | ☑     |
| DE4  | "AFFiNE updates" panel: offer, "Not now", accept    | The offer is clear, asked once, nothing changes without a yes | desktop   | ☑     |
| DE5  | Go back to an older version                         | It starts, or says why not                                    | desktop   | ☑     |
| DE6  | Start twice                                         | The first window comes to the front                           | desktop   | ☐     |
| DE7  | First start without internet                        | Atlas works                                                   | desktop   | ☐     |
| DE8  | Quit while text is typed and while a file is saved  | Nothing lost                                                  | desktop   | ☐     |
| DE9  | `kill -9` and power loss                            | Starts again with the last text                               | desktop   | ◐     |
| DE10 | The process that saves ends                         | A message and a restart button                                | desktop   | ◐     |
| DE11 | A settings file that cannot be read                 | Kept as a copy, a message, the app starts                     | desktop   | ◐     |
| DE12 | Keyring locked at the start                         | Drive stays signed in, a message says what to do              | desktop   | ◐     |

## Window and tray

| ID   | Do this                                             | This must happen                                        | Where   | State |
| ---- | --------------------------------------------------- | ------------------------------------------------------- | ------- | ----- |
| DE13 | Size, place, full screen, second monitor taken away | The window comes back in view                           | desktop | ☐     |
| DE14 | Close, minimize, tray on and off, "Start minimized" | Each combination of the four switches does what it says | desktop | ☐     |
| DE15 | Each entry of the tray menu                         | It works, also with the window closed                   | desktop | ☐     |
| DE16 | Each entry of the app menu and its shortcut         | It works                                                | desktop | ☐     |
| DE17 | Zoom 80 to 200 %                                    | Nothing is cut off, zoom is kept                        | desktop | ☐     |
| DE18 | Light and dark, change of the system theme          | No white flash, tab bar follows                         | desktop | ◐     |
| DE19 | Find in page (Ctrl+F)                               | Next, before, no result, Escape, in split view          | desktop | ☐     |
| DE20 | Quote screen after the last tab, Ctrl+W             | The window stays                                        | desktop | ◐     |

## Tabs

| ID   | Do this                                                         | This must happen                           | Where   | State |
| ---- | --------------------------------------------------------------- | ------------------------------------------ | ------- | ----- |
| DE21 | New, close, middle click, close others, open a closed one again | The right tab is shown, none keeps running | desktop | ◐     |
| DE22 | Pin, unpin, move by drag, duplicate, refresh                    | The clicked tab is meant, order is kept    | desktop | ◐     |
| DE23 | 20 tabs, long titles, narrow window                             | Each tab can be reached                    | desktop | ☐     |
| DE24 | Restart with 10 tabs                                            | All come back at the right page            | desktop | ☐     |
| DE25 | Tabs of two workspaces, one is deleted                          | Its tabs close or show a way out           | desktop | ☐     |
| DE26 | Ctrl+1 to 9, Ctrl+Tab                                           | The right tab                              | desktop | ☐     |

## Split view

| ID   | Do this                                             | This must happen                                        | Where   | State |
| ---- | --------------------------------------------------- | ------------------------------------------------------- | ------- | ----- |
| DE27 | Open from the menu of a row, a link, a tab, by drag | Two and three sides                                     | desktop | ☐     |
| DE28 | Change the width, close one side, order, separate   | Sizes are kept, no empty side                           | desktop | ☐     |
| DE29 | The same doc on both sides                          | Both show each change, the cursor stays                 | desktop | ☐     |
| DE30 | Todos, Habits, Canvas and Settings next to a doc    | Each one fits its half, shortcuts go to the active side | desktop | ☐     |
| DE31 | Export, info, find, Ctrl+A in the right side        | It acts on the right side                               | desktop | ☐     |

## Reminders and focus

| ID   | Do this                                                            | This must happen                             | Where   | State |
| ---- | ------------------------------------------------------------------ | -------------------------------------------- | ------- | ----- |
| DE32 | Todo and habit reminder: window open, in the tray, computer locked | Rings once, on time, with the chosen sound   | desktop | ◐     |
| DE33 | Done, Snooze and a click on the notification                       | Each one works in each of these three states | desktop | ☐     |
| DE34 | Sleep over the time of a reminder and of a focus                   | Told once after waking up                    | desktop | ☐     |
| DE35 | Atlas was closed at the time                                       | Told once at the next start                  | desktop | ◐     |
| DE36 | Change of the time zone and of the clock                           | The clock time stays                         | desktop | ◐     |
| DE37 | Two workspaces in two tabs                                         | Done in one reaches the other at once        | desktop | ☐     |

## With other programs

| ID   | Do this                                              | This must happen                               | Where     | State |
| ---- | ---------------------------------------------------- | ---------------------------------------------- | --------- | ----- |
| DE38 | `affine:` links and links to docs from outside       | The right doc opens, also when Atlas is closed | installed | ☐     |
| DE39 | Web links, mail links, file links                    | Only safe ones open, in the browser            | desktop   | ☐     |
| DE40 | Drag files from the file manager, paste a screenshot | They arrive                                    | desktop   | ☐     |
| DE41 | Save a file, print, PDF                              | The system window opens, Cancel is quiet       | desktop   | ☐     |
| DE42 | Google sign-in in the browser                        | It comes back to Atlas                         | installed | ☐     |
| DE43 | A proxy in the system settings                       | Drive and updates work                         | desktop   | ☐     |
