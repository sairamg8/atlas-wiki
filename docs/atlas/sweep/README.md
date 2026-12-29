# Complete sweep: every screen, every check

Where the last session stopped, and how to go on: [HANDOFF](HANDOFF.md).

Made on 25 December 2026 from the code of branch `atlas-wiki` at `7b2b5e7ac5` and from the "Not reached" lists of [all hunts](../KNOWN-BUGS.md). The hunts before took samples, so each new one found more. This list shows what was checked and what was not.

| Part                                                    | Rows    | Boxes to do              |
| ------------------------------------------------------- | ------- | ------------------------ |
| [1 · Start, sidebar, search, settings](01-shell.md)     | 45      | 320                      |
| [2 · Docs, lists, journals, import, export](02-docs.md) | 45      | 257                      |
| [3 · Text editor and blocks](03-editor.md)              | 36      | 315                      |
| [4 · Canvas](04-canvas.md)                              | 33      | 292                      |
| [5 · Todos and focus](05-todos.md)                      | 42      | 348                      |
| [6 · Habits](06-habits.md)                              | 22      | 98                       |
| [7 · Google Drive, files, backup](07-sync.md)           | 38      | 92                       |
| [8 · Linux desktop app](08-desktop.md)                  | 43      | 43                       |
| [9 · Android app](09-android.md)                        | 36      | 36                       |
| [10 · Whole days of use](10-days.md)                    | 10      | 10                       |
| **All**                                                 | **350** | **1811**, of these 258 ◐ |

## Marks

| Mark | Meaning                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------ |
| ☐    | Not checked                                                                                            |
| ◐    | An old hunt ran a part of this, in the app or in a test, before the last fixes. Do it again completely |
| ☑    | Checked in this sweep, no bug left                                                                     |
| ✗    | Has a bug that is not fixed. Its ID is in [KNOWN-BUGS.md](../KNOWN-BUGS.md)                            |
| –    | Does not apply                                                                                         |

## Columns

| Column  | Do this with the thing in the row                                                                     |
| ------- | ----------------------------------------------------------------------------------------------------- |
| Mouse   | Every button, menu entry and drag; a double click; Cancel                                             |
| Keys    | Tab through it with a focus that can be seen, Enter, Escape, its shortcuts                            |
| Width   | 1280, 1024, 768 and 390 px wide, 400 px high: nothing is cut off, covered or out of reach             |
| Dark    | Dark theme: everything can be read, no light patches                                                  |
| Text    | Empty, only spaces, 200 letters, one long word, emoji, `< > & " / \`                                  |
| Many    | None, one, 100 or more (or the number at the top of the part)                                         |
| Restart | Reload or close in the middle of it, and leave it open over midnight                                  |
| Offline | Without internet, and with a write or request that fails: the real error is shown and nothing is lost |
| Two     | Two tabs, and two devices with the simulated Drive: the same on both, nothing lost                    |
| Full    | localStorage full, and disk full: a message, old data safe, goes on when there is space               |

The other tables have one box for each row. "Where" says what it needs: `web` (dev server), `desktop` (packaged app on a hidden display), `emulator` (no window), and three that need you: `installed` (the real package), `phone`, `account` (a real Google account).

## Order

1. **Data first:** the columns Restart, Offline, Two and Full of all parts, and all of part 7.
2. **Then the ☐ boxes** of parts 3, 5, 4, 2, 6, 1.
3. **Then parts 8 and 9**, then the ◐ boxes that are left.
4. **Then part 10.**
5. **At the end** the rows for `phone`, `account` and `installed`, together with the open list in [KNOWN-BUGS.md](../KNOWN-BUGS.md).

## Rules

- **Reading code never ticks a box.** Only a run in the app or in a test does.
- **Every box counts.** After a bug, finish the row. Do not stop after 10 or 20 bugs.
- **Tick at once,** row by row, and commit the file, so that the next session goes on at the first open box.
- **A bug** gets a line in KNOWN-BUGS.md with the ID of its row and the column, for example `ED14 Offline`. Fix it with a test that fails on the old code, then check the whole row again.
- **A look bug (CSS) counts** as much as a logic bug.
- **After a fix in a shared part** (menus, dialogs, storage, sync) the ☑ of the rows that use it go back to ◐.
- **No new features during the sweep.** A feature that is added anyway gets its own rows, all ☐.
- **A screen that is missing here** gets a new row at the end of its table, also when it works.
- **Proof** (script or picture) goes to `.atlas-sync/resume/sweep/<row ID>/`, which is not in Git.

## Complete means

1. No ☐, ◐ or ✗ is left in parts 1 to 10.
2. A second pass over all rows that had a high or medium bug finds no new high or medium bug.

This does not prove that there are no bugs. It proves what was checked.

How many boxes are left, by part:

```bash
for f in docs/atlas/sweep/[01]*.md; do echo "$f $(grep '^|' "$f" | grep -o '[☐◐✗]' | wc -l)"; done
```

## Not part of it

- "Limits we accept" in [KNOWN-BUGS.md](../KNOWN-BUGS.md).
- Other languages and right-to-left layout: English first (decision of 25 December).
- macOS, Windows, iPhone, the meeting recorder (not on Linux), and switches that only canary builds show.
