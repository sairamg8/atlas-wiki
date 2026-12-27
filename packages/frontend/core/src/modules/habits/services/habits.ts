import { LiveData, Service } from '@toeverything/infra';
import { isEqual } from 'lodash-es';
import { map } from 'rxjs';

import type { WorkspaceDBService } from '../../db';
import {
  EVERY_DAY,
  type Habit,
  type HabitDraft,
  newTimesOver,
  nextDate,
  readHabit,
  sortedTimes,
  tickKey,
  timesOver,
} from '../habit';
import { dayOf } from '../stats';

/** The habits of a workspace. Dates are local "YYYY-MM-DD"; `today` always comes from the caller. */
export class HabitsService extends Service {
  constructor(private readonly dbService: WorkspaceDBService) {
    super();
  }

  private get table() {
    return this.dbService.db.habits;
  }

  /** Oldest first. */
  readonly habits$ = LiveData.from<Habit[]>(
    this.table
      .find$()
      .pipe(
        map(rows =>
          rows
            .map(readHabit)
            .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1))
        )
      ),
    []
  );

  readonly isLoading$ = this.table.isLoading$;

  add(draft: HabitDraft, today: string): string {
    const plan = planOf(draft);
    return this.table.create({
      name: draft.name.trim(),
      notes: draft.notes.trim(),
      createdAt: Date.now(),
      leadMin: draft.leadMin ?? undefined,
      everyMin: draft.everyMin ?? undefined,
      [`plan:${today}`]: { ...plan, over: timesOver(plan.times, today) },
    }).id;
  }

  /**
   * `draft` has only what the user changed: the form can be open for long, and a change from
   * another device to the rest stays.
   */
  edit(id: string, draft: Partial<HabitDraft>, today: string) {
    const habit = this.get(id);
    if (!habit) return;
    const change: Record<string, unknown> = {};
    const { leadMin, everyMin } = draft;
    const name = draft.name?.trim() ?? habit.name;
    const notes = draft.notes?.trim() ?? habit.notes;
    if (name !== habit.name) change.name = name;
    if (notes !== habit.notes) change.notes = notes;
    if (leadMin !== undefined && leadMin !== habit.leadMin)
      change.leadMin = leadMin;
    if (everyMin !== undefined && everyMin !== habit.everyMin)
      change.everyMin = everyMin;

    // A day that is finished stays as it is, and the new schedule starts tomorrow.
    const finished = dayOf(habit, today, today).state === 'done';
    const start = finished ? nextDate(today) : today;
    const old = habit.plans.at(-1);
    const plan = planOf({
      days: draft.days ?? old?.days ?? EVERY_DAY,
      times: draft.times ?? (old?.times ?? []).map(time => ({ time })),
    });
    if (old?.days !== plan.days || !isEqual(old.times, plan.times)) {
      const over = finished ? [] : newTimesOver(habit, plan.times, today);
      change[`plan:${start}`] = { ...plan, over };
      // From an edit on a finished day, or from a device that was in tomorrow already.
      for (const { from } of habit.plans)
        if (from > start) change[`plan:${from}`] = null;
    }
    // A time that was moved takes today's tick along.
    const moved = (draft.times ?? []).flatMap(({ was, time }) =>
      !finished && was && was !== time && habit.done.has(tickKey(today, was))
        ? [{ was, time }]
        : []
    );
    for (const { was } of moved) change[`done:${tickKey(today, was)}`] = false;
    for (const { time } of moved) change[`done:${tickKey(today, time)}`] = true;

    if (Object.keys(change).length) this.table.update(id, change);
  }

  tick(id: string, date: string, time: string, done: boolean) {
    this.write(id, { [`done:${tickKey(date, time)}`]: done });
  }

  /** Quiet this time of the habit until a moment, on every device. */
  snooze(id: string, time: string, untilMs: number) {
    this.write(id, { [`snooze:${time}`]: untilMs });
  }

  remove(id: string) {
    this.table.delete(id);
  }

  private get(id: string) {
    return this.habits$.value.find(habit => habit.id === id);
  }

  private write(id: string, change: Record<string, unknown>) {
    // It can be deleted on another device while its page or its alarm is still open.
    if (this.get(id)) this.table.update(id, change);
  }
}

const planOf = (draft: Pick<HabitDraft, 'days' | 'times'>) => ({
  days: draft.days,
  times: sortedTimes(draft.times.map(t => t.time)),
});
