# Sweep 7 · Google Drive, files, backup

What the marks and columns mean: [README](README.md). "web" here means two browser profiles and the simulated Drive of the tests. "account" needs your Google account.

## Screens

| ID  | What                                                      | Check                                                 | Mouse | Keys | Width | Dark | Text | Many | Restart | Offline | Two | Full |
| --- | --------------------------------------------------------- | ----------------------------------------------------- | ----- | ---- | ----- | ---- | ---- | ---- | ------- | ------- | --- | ---- |
| SY1 | Settings, Storage: Google account                         | Sign in, code, Cancel, error, sign out                | ☑     | ☑    | ☑     | ☑    | –    | –    | ☑       | ☑       | ☑   | ☑    |
| SY2 | Settings, Storage: sync and activity                      | Sync now, list of activity, long errors               | ☑     | ☑    | ☑     | ☑    | ☑    | ☑    | –       | ☑       | ☑   | ☑    |
| SY3 | Settings, Storage: files                                  | Used and unused files, delete unused, very many files | ☑     | ☑    | ☑     | ☑    | ☑    | ☑    | ☑       | ☑       | ☑   | ☑    |
| SY4 | Settings, Storage: Full Backup and Quick Export (desktop) | Both kinds, Cancel, folder without permission         | ☑     | ☑    | ☐     | ☐    | ☐    | ☐    | ☐       | –       | –   | –    |
| SY5 | Settings, Backup: archived workspaces (desktop)           | Open again, delete, second page                       | ☑     | ☐    | ◐     | ☐    | ☐    | ☑    | ☐       | –       | –   | –    |
| SY6 | Markdown folder sync (desktop, experimental)              | Not in the app: no screen uses it                     | –     | –    | –     | –    | –    | –    | –       | –       | –   | –    |
| SY7 | Sync state in Todos and its window                        | Local only, syncing, error, sync now                  | ☑     | ☑    | ☑     | ☑    | ☑    | ☑    | ☑       | ☑       | ☑   | ☑    |

## Two devices edit

| ID   | Do this                                                                             | This must happen                             | Where | State |
| ---- | ----------------------------------------------------------------------------------- | -------------------------------------------- | ----- | ----- |
| SY8  | The same paragraph of a doc, both online                                            | Both texts are there, the same on both       | web   | ☑     |
| SY9  | The same doc, both offline for a day, then online                                   | Nothing lost, the same on both               | web   | ☑     |
| SY10 | The same database row, table, canvas object                                         | The same on both                             | web   | ☑     |
| SY11 | The same field of a todo                                                            | The later edit wins, also with a wrong clock | web   | ☑     |
| SY12 | One deletes a doc, the other one edits it                                           | One clear result, the same on both           | web   | ☑     |
| SY13 | One moves a folder, the other one deletes it                                        | No doc disappears                            | web   | ☑     |
| SY14 | Both make a doc link, tag or folder with one name                                   | No loss                                      | web   | ☑     |
| SY15 | Rename, delete, archive a workspace on one                                          | The other one follows, unsent edits are kept | web   | ☑     |
| SY16 | A new doc with pictures is opened on the other device before the pictures are there | They show up by themselves later             | web   | ☑     |
| SY17 | The same profile in two tabs, both edit                                             | Nothing is overwritten                       | web   | ☑     |

## Interruptions

| ID   | Do this                                                    | This must happen                                   | Where   | State |
| ---- | ---------------------------------------------------------- | -------------------------------------------------- | ------- | ----- |
| SY18 | Close the app in the middle of an upload and of a download | It goes on at the next start                       | web     | ☑     |
| SY19 | Internet goes away and comes back many times               | No doubled data, state is right                    | web     | ☑     |
| SY20 | Computer sleeps during a sync                              | It goes on                                         | desktop | ☑     |
| SY21 | File over 5 MB, line cut in the middle                     | The file arrives whole                             | web     | ☑     |
| SY22 | First download: 300 docs, 200 files, one is broken         | All others arrive, the error is named              | web     | ☑     |
| SY23 | Drive says "too many requests", "error 500"                | It waits and tries again                           | web     | ☑     |
| SY24 | Drive is full                                              | A clear message, goes on after space is made       | web     | ☑     |
| SY25 | The disk of the device is full                             | A message, nothing overwritten, goes on afterwards | desktop | ☑     |
| SY26 | Clock two hours wrong                                      | No older text wins                                 | web     | ☑     |

## Changes on Drive by hand, and accounts

| ID   | Do this                                                        | This must happen                          | Where   | State |
| ---- | -------------------------------------------------------------- | ----------------------------------------- | ------- | ----- |
| SY27 | The Atlas folder is put into the trash, renamed, moved, copied | No data lost, a clear state               | web     | ☑     |
| SY28 | One file is deleted by hand                                    | Uploaded again from a device that has it  | web     | ☑     |
| SY29 | Access is taken back in the Google account                     | Atlas asks to sign in, local work is safe | web     | ☑     |
| SY30 | Sign out, work, sign in again                                  | All edits arrive                          | web     | ☑     |
| SY31 | Sign in to a second account                                    | No data goes to the wrong account         | web     | ☑     |
| SY32 | Two Atlas versions, one older                                  | Both keep all fields                      | web     | ☑     |
| SY33 | Everything above once with the real Drive                      | The same                                  | account | ☐     |

## Backup and restore

| ID   | Do this                                      | This must happen                                             | Where   | State |
| ---- | -------------------------------------------- | ------------------------------------------------------------ | ------- | ----- |
| SY34 | Full backup, then restore on an empty device | Docs, canvases, todos, habits, files, settings are all there | desktop | ☑     |
| SY35 | Quick export, then import                    | A new workspace with everything                              | desktop | ☑     |
| SY36 | A backup from version 1.0.2                  | It opens                                                     | desktop | ☑     |
| SY37 | Restore while signed in to Drive             | No old data over newer data                                  | desktop | ☑     |
| SY38 | A cut-off or wrong backup file               | A message, nothing changed                                   | desktop | ☑     |
