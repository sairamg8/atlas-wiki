# Habits: bug hunt report, 25 December 2026

> **All findings here are fixed** (25 December 2026). IDs in [RESULTS.md](../RESULTS.md): findings 1 to 9 are H1 to H9.

Paths are relative to `packages/frontend/core/src/desktop/pages/workspace/habits/` unless they start with another folder. Scripts: `.atlas-sync/resume/bug-hunt-2026-12-25/habits/`.

## H1 · medium · LOGIC · A tick on the day a habit was made cannot be put back after one wrong press

- **Where:** `packages/frontend/core/src/modules/habits/stats.ts:35-38` (filter in `dayOf`), `day-mark.tsx:66-72`.
- **Trigger:** At 15:00 add a habit with the time the form suggests (09:00). Tick it. On a later day press that cell once, for example by mistake or to look at it.
- **User sees:** The tick turns into a dash, "not scheduled". The cell is no button any more, so the tick cannot come back. The streak and the rate lose that day.
- **Evidence:** REPRODUCED, `habits/a2.mjs` part `firstday`: next day "Walk, Fri, Dec 25, done", 1 in a row; after one press "not scheduled", element `SPAN`. `dayOf` keeps a time that was over at the start only while it is ticked or the day is today.
- **Same cause:** a habit with several times loses the row from its menu as soon as that row is unticked.
- **Fix:** Keep such times in the cell on past days as something that can be ticked, and leave them out only of the counts and of "missed".

## H2 · low · CSS · "Not scheduled: ..." with a long name makes the whole page scroll sideways

- **Where:** `day-list.css.ts:132` (`free`), text from `day-list.tsx:117`.
- **Trigger:** 390 px wide. A habit with a long name without spaces that is not for today.
- **User sees:** The line runs out of the window and the whole page can be pushed sideways.
- **Evidence:** REPRODUCED, `habits/a1.mjs` part `390`, `list390.png`: the page is 500 px wide in 390 px.
- **Fix:** `overflowWrap: 'anywhere'` on `free`, as `name` in the same file has.

## H3 · low · CSS · "Delete ...?" with a long name runs out of the dialog

- **Where:** `index.tsx:64` with the title of `packages/frontend/component/src/ui/modal`.
- **Trigger:** Delete a habit with a long name without spaces.
- **User sees:** The name runs out of the dialog and over the page behind it, to the window edge.
- **Evidence:** REPRODUCED, `habits/a1.mjs` part `1280dark`, `confirm1280dark.png`.
- **Fix:** `overflowWrap: 'anywhere'` on the title of the dialog.

## H4 · low · CSS · The week table scrolls sideways by a few pixels in a pane 720 to 740 px wide

- **Where:** `index.tsx:149` (`useNarrow(720)`), `index.css.ts:92` (`minWidth: 700`), `index.css.ts:37` (padding up to 22 px on each side).
- **Trigger:** A split view or window that leaves 720 to 740 px for the page.
- **User sees:** The table has a scroll bar of its own and the end of the last column is cut off.
- **Evidence:** REPRODUCED, `habits/a2.mjs` part `widths`: at 725 px 16 px too wide, at 731 px 10 px, at 754 px none.
- **Fix:** Show the table from 746 px on, `useNarrow(746)`.

## H5 · medium · CSS · The habit alarm (and every notification) is cut off at the right edge below 600 px

- **Where:** `packages/frontend/component/src/ui/notification/desktop/notification-center.tsx:9-14`.
- **Trigger:** 390 px wide (phone or small window). A habit rings.
- **User sees:** The card starts 16 px from the left and ends 16 px outside the window: no right border, the close button and "Snooze 10 min" touch the edge.
- **Evidence:** REPRODUCED, `habits/a3.mjs` part `toast`, `toast390.png`; the card ends at 406 px of 390 px. sonner sets `width: calc(100% - 2 * offset)` below 600 px, and the inline `width: '100%'` of `toastOptions` wins over it.
- **Fix:** Remove `width: '100%'` from `toastOptions.style` and set `width: var(--width)` in the class `cardWrapper` only above 600 px.

## H6 · low · LOGIC · "Snooze 10 min" shortly before midnight never rings when "Ring again" is on

- **Where:** `packages/frontend/core/src/modules/habits/alerts.ts:79-88` (`if (atMs >= end ...) return []`, `end` is midnight).
- **Trigger:** A habit at 23:55 with "Ring again: every 30 min". Press "Snooze 10 min" when it rings.
- **User sees:** Nothing at 00:05, and no word about it. Without "Ring again" the same snooze rings.
- **Evidence:** REPRODUCED, `habits/a5.mjs`: 12:55 with ring again rings at 13:05; 23:55 without it rings at 00:05; 23:55 with it: never.
- **Fix:** Drop a snoozed alarm only when the next time of the habit took over; after midnight let it ring once (`end` at least `until` plus one minute).

## H7 · low · LOGIC · After a flight to the west the first day of a habit becomes "missed" and its streak is lost

- **Where:** `packages/frontend/core/src/modules/habits/habit.ts:127-133` (`isBeforeStart` compares the local time with `createdAt`), `packages/frontend/core/src/modules/habits/services/habits.ts:44-53` (`add` stores no `over`).
- **Trigger:** In India at 12:00 make a habit for 09:00 and 21:00 and tick 21:00. Open Atlas in New York, or on a second device with another time zone.
- **User sees:** The finished first day becomes 1/2, "1 in a row" becomes 0 and 100 % becomes 50 %.
- **Evidence:** REPRODUCED, `habits/a6.mjs` part `tz`. 09:00 in New York is later than the moment the habit was made. A later change of the times does not have this: it stores the list `over`.
- **Fix:** Store `over` in `add` too (`newTimesOver` logic for a new habit) and use `createdAt` only for habits without it.

## H8 · low · CSS · Keyboard focus is invisible in the day list and on parts of the form

- **Where:** `day-list.css.ts:18` (`day`), `:89` (`tick`), `habit-form.css.ts:91` (`timeInput`), `:104` (`addTime`), `:130` (`select`). The reset in `packages/frontend/component/src/theme/global.css:170` takes the outline of the browser away.
- **Trigger:** A window with less than 720 px for the page (split view, 200 % zoom). Go through the week and the ticks with Tab. The same in the form from the times to "Ring again".
- **User sees:** Nothing shows which day, tick, button or menu Space or Enter will press.
- **Evidence:** REPRODUCED, `habits/a8.mjs`: these elements match `:focus-visible` with outline `none` and no shadow. The weekday buttons of the form and the cells of the week table do have a 2 px line.
- **Fix:** The `focus` style of `habit-form.css.ts:5` on these five classes too.

## H9 · low · CSS · The year map shows January instead of today after the pane gets narrower

- **Where:** `year.tsx:49-55` (the effect scrolls only when `today` changes).
- **Trigger:** Open Habits in a wide window, then make the pane narrower than the map (split view, smaller window, phone turned upright).
- **User sees:** The map starts in January; December with the latest ticks is out of view. Opened narrow, it shows today.
- **Evidence:** REPRODUCED, `habits/a7.mjs` part `phone details`: scroll position 354 of 368 when opened, 0 after wide and back to 390 px.
- **Fix:** Scroll to today again when the width of the box changes (`observeResize`, as in `use-narrow.ts`).

## Checked and found sound

- Reproduced as right: double click on "Add habit" and Enter three times make one habit; midnight over a year border with the page open (title, week, year map, streak); month and year change in the detail view; the sidebar entry goes back from one habit to all; nine habits with the same name; the list of times stays open for several ticks, Escape gives the focus back; an edit on a finished day keeps today and starts tomorrow; Done on the alarm card ticks the right habit; Snooze at noon; 35 habits (one scroll bar, 149 ms for a tick on the busy test server); Telugu, Hindi, Arabic and emoji names; 1024, 768, 640, 480 and 390 px; a 400 px high window (the form scrolls, Save can be reached); dark and light.
- Read: `stats.ts` and `services/habits.ts` over month, year, leap day and summer time; swapped and moved times keep the right ticks; `next-dates.ts` and `TaskReminderDates.kt` with a lead time over midnight; the copies and waiting presses in localStorage; deletion of the row with its ticks; more than 200 alarms (the host makes the next date itself).
- There is no setting for the first day of the week, no archive, no colour or icon per habit and no "times per week", so nothing to test there. The week always starts on Monday, by design.

## Not reached

- Split view itself (it opens only in the desktop app). Only the widths it gives were tested. Two views with the same habit: read, a deleted one shows the list.
- Real notifications of Linux and Android, and Android's Back button on the open list of times.
- Two devices that change the same habit at the same time (read, and covered by `habits-sync.spec.ts`).

## Old names seen

- `packages/frontend/core/src/desktop/components/document-title/index.tsx:15` and `:18`: the window title is "Read · AFFiNE" on the page of a habit, "AFFiNE" without a view title.
