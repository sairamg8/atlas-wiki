# Habit tracker: bugs to avoid and tests

Written before the code, 24 December 2026. Each line is a way this feature can go wrong and the test that has to catch it. `[x]` means that the test exists and passes. Concept: [habit-tracker.md](habit-tracker.md).

## Dates

- [x] **D1** The page is open at midnight: "today" moves on without a reload.
- [x] **D2** Adding days across a change to or from summer time never skips or repeats a date.
- [x] **D3** A week across New Year, and 29 February, have the right dates.
- [x] **D4** The week starts on Monday, also when the page opens on a Sunday.
- [x] **D5** A tick from a device that is already in tomorrow shows as done, but does not count before that day comes.

## Schedule

- [x] **P1** No day before the habit was made is missed. The same goes for the times of the first day that were over by then. They can be ticked on that day.
- [x] **P9** A time that is over already when it is added today does not ring and is not missed today. It can be ticked.
- [x] **P2** A changed schedule leaves the past as it was.
- [x] **P3** Two changes on one day: the last one counts.
- [x] **P4** Moving a time from 09:00 to 09:30 keeps today's tick of 09:00.
- [x] **P8** A day that is finished stays finished, whatever is changed: a time added, moved or replaced, all times removed, other days.
- [x] **P5** The same time twice is not possible. Times are sorted, whatever order they were typed in.
- [x] **P6** No day chosen, or an empty name: Save is off.
- [x] **P7** Broken data (wrong days, wrong time, no schedule at all) shows an empty habit and never crashes the page.

## Streak, rate, totals

- [x] **S1** An open today does not break the streak.
- [x] **S2** Days that are not scheduled neither break nor add.
- [x] **S3** A missed day breaks it. Ticking that day later heals it, unticking breaks it again.
- [x] **S4** With three times a day, two ticks are not a done day.
- [x] **S5** The best streak is never lower than the current one.
- [x] **S6** A new habit has no rate yet: a dash, not "NaN %" and not 0 %.
- [x] **S7** Today counts only what is ticked, in the rate.
- [x] **S8** A day on which nothing is scheduled has no share: not "0/0", and not a full day.
- [x] **S9** Ten years of a daily habit are counted in one pass over the days (17 ms). The table counts back only from today.

## Storage and sync

- [x] **Y1** Two devices tick different times or days offline: both ticks stay.
- [x] **Y2** One device ticks, the other renames: both stay.
- [x] **Y3** The same time ticked on one device and unticked on the other: both devices end up equal.
- [x] **Y4** Deleted on one device, ticked on the other: the habit stays deleted and no nameless habit comes back.
- [x] **Y5** While the table is loading, the page says so. It never says "no habits yet".
- [x] **Y6** A deleted habit leaves only its id and the mark "deleted" in the database, on every device.

## Reminders

- [x] **R1** Habits never remove a todo alarm, and todos never remove a habit alarm.
- [x] **R2** App start: the alarms of habits stay while the workspace is still loading.
- [x] **R3** Another workspace is opened: the habits of the first one keep ringing. A deleted workspace stops.
- [x] **R4** Done at 09:00 ends 09:00 of that day and leaves 21:00 and tomorrow.
- [x] **R5** Done on yesterday's notification ticks yesterday.
- [x] **R6** Done for a workspace that is not open is kept, and applied once when it opens.
- [x] **R7** A press of a habit never changes a todo, and the other way round.
- [x] **R8** A tick in the app ends the alarm of that time today, not of tomorrow.
- [x] **R9** Snooze moves one time by 10 minutes. The alarm list sent afterwards must not cancel it.
- [x] **R10** "Ring again" stops at the next time of the habit and at midnight.
- [x] **R11** No reminder without a time, and none on days that are not scheduled.
- [x] **R12** More than 200 habit alarms: the soonest stay, and all todo alarms stay.
- [x] **R13** The phone moved to another time zone: 09:00 rings at 09:00 there, also for a workspace that is not open.
- [x] **R14** The alert inside the app rings once for each time, and not again after a reload.
- [x] **R16** A new habit is quiet for the times that were over when it was made.
- [x] **R17** Desktop: Done or Snooze in one tab counts at once in the tab that has the workspace open.
- [x] **R18** With a full localStorage, Done and Snooze from the phone still count, for habits and todos, and the alert inside the app rings once.
- [x] **R15** Atlas is not opened for months: every time keeps ringing, on its days only, also after Done, Snooze, a restart of the phone and in another time zone.

## Page

- [x] **U1** A cell with one time is ticked with one press. A cell with several opens the list of its times.
- [x] **U2** Later days cannot be ticked.
- [x] **U3** The habit is deleted on another device while its page is open: back to the list.
- [x] **U4** Delete asks first and says that the history goes too.
- [x] **U5** Every cell says habit, date and state to a screen reader.
- [x] **U6** `/habits` opens the page and not a note with that id. The tab has its own title and icon.

## Only on a real phone

- [ ] Three habits at the same minute: three notifications, each with its own Done.
- [ ] Alarm with the app closed, Done on it, then open the app: the tick is there.
- [ ] Restart of the phone with habit alarms waiting.
