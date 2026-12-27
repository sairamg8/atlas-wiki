# Habit tracker: concept

State: 24 December 2026, built on the branch `habits`. Not yet tried on a real phone. Screens: [Atlas habit tracker](https://claude.ai/artifact/VzR9CsXVDUwqbLbCpPkDLe) (sample data, private to the owner). Bugs to avoid and tests: [habit-tracker-tests.md](habit-tracker-tests.md).

## The idea in one paragraph

Habits is a feature of its own, next to Todos and Canvas: its own entry in the sidebar, its own page `/habits`, its own data. A habit has a name, the days of the week it is for, and any number of times a day. Every time gets its own tick. The only thing it shares with Todos is the part that rings.

## Tracking several habits at once

1. **One row per habit, one column per day.** The column answers "what is left today", the row "how is this habit going". A narrow window or a phone shows one day as a list instead, grouped by Morning (before 12:00), Afternoon (before 17:00), Evening and Any time.
2. **Several times a day.** Medicine at 09:00, 14:00 and 21:00 is one habit with three ticks. In the table its cell shows 1/3, 2/3, then a check. In the day list each time is a row in its own part of the day.
3. **States of a day.** Done (every time ticked), partly done, to do (today), missed (past), not scheduled, later. "Not scheduled" keeps a weekday habit from losing its streak on Saturday.
4. **Streaks belong to one habit.** They count scheduled days in a row on which everything was ticked. There is no shared streak: with 5 habits that each succeed 90 % of the time, all 5 succeed on only 59 % of days (0.9^5).
5. **One unit for all totals: the tick.** "5 of 8 done" today, the last 30 days of a habit, and the colour of a day in the yearly heatmap are all ticks done / ticks scheduled. Today counts only what is ticked, or every rate would drop each morning.

| Heatmap level    | 0       | 1          | 2          | 3          | 4   |
| ---------------- | ------- | ---------- | ---------- | ---------- | --- |
| Share of the day | nothing | under 40 % | 40 to 69 % | 70 to 99 % | all |

## Where the data is

One new table in the workspace database, `habits`, like the `folders` of Canvas. It belongs to the workspace and syncs with it. One row per habit:

| Field                        | Example                                              | Meaning                                                                    |
| ---------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------- |
| `name`, `notes`, `createdAt` |                                                      |                                                                            |
| `leadMin`                    | `0`                                                  | Minutes before the time; empty: no reminder                                |
| `everyMin`                   | `10`                                                 | Ring again until ticked; empty: ring once                                  |
| `plan:2026-12-24`            | `{ "days": "1111100", "times": ["09:00", "21:00"] }` | The schedule from this date on, Monday first                               |
| `done:2026-12-24:09:00`      | `true`                                               | The tick of one time. `any` in place of the time for a habit without times |
| `snooze:09:00`               | `1798129226000`                                      | That time is quiet until this moment                                       |

- **Every tick is a field of its own.** Two devices that tick different times, or tick while the other one renames the habit, never collide. For the same tick the database picks the same winner on all devices.
- **A schedule has a date.** A changed schedule starts today, and past days keep the one they had. When today is finished already, it starts tomorrow, so that an edit never takes a finished day or the streak away.
- **Times that are over already** when a schedule is chosen stand in its `over`, for example `["08:00"]`. They do not ring and are not missed on that first day.
- **An older version of the app** does not know the table. It leaves it alone.

## Reminders: the todo alarms, not a second system

Todos already have what a habit needs: exact alarms with the app closed, 45 seconds of sound, Done and Snooze on the notification, "ring again until done", alarms after a restart of the phone, and the same in the desktop app. Habits hand their alarms to that part. The form "New habit" has its own fields for it: the times of the day, how long before the time to remind, and "Ring again" until the tick. What was added:

1. **One list.** The phone and the desktop app replace their whole list each time. If Habits sent a list of its own, it would delete all todo alarms. So both are joined before they are sent.
2. **Every time is a separate alarm series.** On the phone, Done also ends older alarms of the same todo. Each time of a habit gets its own id (`habit/<workspace>/<habit>/<time>`), so Done at 09:00 leaves 21:00 alone.
3. **Done finds its way back.** The press waits on the phone until the app opens, and the todos throw away a press that belongs to no todo. Presses of habits go to a queue of their own, kept until their workspace is open.
4. **Alarms never run out.** The app hands over only the next alarm of each time, with the days of the week it comes again on. When it comes due, the phone or the desktop app makes the one after it, so a reminder goes on for months without opening Atlas. Daily, weekday and weekly todos work the same way. A monthly todo has no days of the week and gets 30 dates, which is two and a half years. See "Why the phone makes the next date" below.
5. **Room for both.** Todos keep up to 200 alarms on the phone and habits another 200. 6 habits with 3 times need 18. Android allows 500 for one app.
6. **"Ring again" stops** when the time is ticked, at the next time of the same habit, or at midnight.

### Why the phone makes the next date

Until 24 December 2026 the app handed over 7 days of alarms, and 30 dates of a repeating todo. A new list was only made while Atlas was open, so reminders ended after a week, also when every one was answered with Done on the notification.

- **More days in the list** would only move the end, and 200 alarms are full after 33 days with 6 daily times.
- **Waking the app in the background** to make a new list needs the web page, which Android starts only for the screen.
- **Chosen: the weekdays travel with the alarm** (`days` in `services/taskReminders.ts`). The next date needs no data from the app: same time, next day that is not free. The code is small and the same on both sides: `TaskReminderDates.kt` and `tessera-focus/next-dates.ts`.

What follows from it:

- The phone knows nothing about changes made on another device until Atlas is opened. That was so before.
- The notification of a new date takes the place of the one of the day before. Android shows at most 50 notifications of one app and silently drops the rest.
- Android can put an app that was not used for some months to sleep, and then no alarm rings. The switch is in the settings of the phone, under the app: "Pause app activity if unused" (the name differs by maker).

## Not in the first version

- **Pause or skip a day** (holiday, illness). First candidate for the second version.
- **"3 times a week"** without fixed days, and habits once a month. A repeating todo covers the second.
- **Amounts**, such as 2 litres of water.
- **A habit ticked by the focus timer.**
