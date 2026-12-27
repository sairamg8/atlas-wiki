import { ALL_WORKSPACES_ID, type TesseraItem } from "./types.ts";
import { isValidIsoDate, shiftLocalIsoDate, toLocalIsoDate } from "./time.ts";
import { canonicalItemContent, fieldEqual } from "./itemBase.ts";
import { chosenDate, isLaterRepeatDate } from "./todoRepeat.ts";

/**
 * A "ring until done" todo that was not carried yesterday has no alarm of that day, unless it repeats on it. It is quiet
 * until its time today, instead of ringing for yesterday as soon as Atlas opens.
 */
function quietUntilToday(item: TesseraItem, todayIso: string): Pick<TesseraItem, "snoozedUntil"> {
  const yesterday = shiftLocalIsoDate(todayIso, -1);
  if (!item.alertEveryMin || item.dueDate! >= yesterday || isLaterRepeatDate(item, yesterday)) return {};
  const due = new Date(`${todayIso}T${item.dueTime}`).getTime();
  return Number.isNaN(due) ? {} : { snoozedUntil: due - (item.alertBeforeMin ?? 0) * 60_000 };
}

/**
 * Rolls over any non-deleted, unfinished tasks whose dueDate is strictly before `todayIso`
 * to `todayIso`, preserving their original dueDate in `carriedFromDate`.
 */
export function rollOverOverdueItems(
  items: TesseraItem[],
  todayIso: string,
  nowTs: number = Date.now(),
  opts?: { workspaceId?: string }
): { items: TesseraItem[]; carriedCount: number } {
  const wsFilter = opts?.workspaceId && opts.workspaceId !== ALL_WORKSPACES_ID ? opts.workspaceId : null;
  let carriedCount = 0;
  const next = items.map((it) => {
    if (it.deletedAt || it.status === "done") return it;
    if (wsFilter && it.workspaceId !== wsFilter) return it;
    if (!it.dueDate || !isValidIsoDate(it.dueDate) || it.dueDate >= todayIso) return it;
    carriedCount += 1;
    return {
      ...it,
      dueDate: todayIso,
      carriedFromDate: it.carriedFromDate || it.dueDate,
      ...quietUntilToday(it, todayIso),
      updatedAt: nowTs
    };
  });
  return carriedCount > 0 ? { items: next, carriedCount } : { items, carriedCount: 0 };
}

/**
 * Computes the dueDate + carriedFromDate patch when a user explicitly changes or clears a task's dueDate.
 * Clears stale `carriedFromDate` on clear, future reschedule, or explicit move to Today.
 */
export function resolveDueDatePatch(
  existing: Pick<TesseraItem, "dueDate" | "carriedFromDate">,
  nextDueDate: string | null | undefined,
  todayIso: string
): Pick<TesseraItem, "dueDate" | "carriedFromDate"> {
  const validNext = isValidIsoDate(nextDueDate) ? nextDueDate : null;
  if (validNext === null || validNext > todayIso) {
    return { dueDate: validNext, carriedFromDate: null };
  }
  if (validNext === todayIso && existing.dueDate !== todayIso) {
    return { dueDate: validNext, carriedFromDate: null };
  }
  return {
    dueDate: validNext,
    carriedFromDate: existing.carriedFromDate ?? null
  };
}

/**
 * True when `item` got its dueDate from `rollOverOverdueItems` since `base`, not from the user:
 * the day moved later and `carriedFromDate` still names the day it came from.
 */
export function isCarryForward(base: TesseraItem | null, item: TesseraItem): boolean {
  if (!base?.dueDate || !item.dueDate || item.dueDate <= base.dueDate) return false;
  return item.carriedFromDate === (base.carriedFromDate || base.dueDate);
}

function withDatesOf(item: TesseraItem, source: TesseraItem): TesseraItem {
  return { ...item, dueDate: source.dueDate ?? null, carriedFromDate: source.carriedFromDate ?? null };
}

/** Gives up the carried day of `item` when `other` holds a user decision (or a later carry) that outranks it. */
function yieldCarryForward(base: TesseraItem | null, item: TesseraItem, other: TesseraItem): TesseraItem {
  if (!base || !isCarryForward(base, item)) return item;
  const uncarried = withDatesOf(item, base);
  if (item.snoozedUntil && item.snoozedUntil !== base.snoozedUntil) {
    const day = toLocalIsoDate(item.snoozedUntil + (base.alertBeforeMin ?? 0) * 60_000);
    if (quietUntilToday(base, day).snoozedUntil === item.snoozedUntil) uncarried.snoozedUntil = base.snoozedUntil;
  }
  const onlyCarried = canonicalItemContent(uncarried) === canonicalItemContent(base);
  if (item.deletedAt || other.deletedAt) return onlyCarried ? uncarried : item;

  if (isCarryForward(base, other)) {
    const itemDone = item.status === "done";
    const otherDone = other.status === "done";
    // A completed todo keeps its day; otherwise the later day is the current one.
    const keepsDay = itemDone === otherDone ? item.dueDate! >= other.dueDate! : itemDone;
    if (keepsDay) return item;
  } else if (fieldEqual(other.dueDate, base.dueDate) && fieldEqual(other.carriedFromDate, base.carriedFromDate)) {
    return item;
  }
  return onlyCarried ? uncarried : withDatesOf(item, other);
}

function movedToNextDate(base: TesseraItem, item: TesseraItem): boolean {
  return Boolean(base.repeat) && isLaterRepeatDate(base, chosenDate(item) ?? "");
}

/**
 * When `other` completed a repeating todo, the ticks of `item` belong to a date that is over: it takes those of
 * `other`. Its other changes to subtasks stay. If both completed it, the later date counts.
 */
function yieldToNextDate(base: TesseraItem | null, item: TesseraItem, other: TesseraItem): TesseraItem {
  if (!base || item.deletedAt || other.deletedAt || !movedToNextDate(base, other)) return item;
  const bothMoved = movedToNextDate(base, item);
  if (bothMoved && chosenDate(item)! >= chosenDate(other)!) return item;
  // The user gave it another date: as for every field, the newer change wins.
  const rescheduled = !bothMoved && chosenDate(item) !== chosenDate(base);
  if (rescheduled && item.updatedAt >= other.updatedAt) return item;

  const doneIn = (side: TesseraItem, id: string) => side.items?.find((step) => step.id === id)?.done;
  const items = item.items?.map((step) => ({
    ...step,
    done: doneIn(other, step.id) ?? doneIn(base, step.id) ?? false
  }));
  const next = fieldEqual(items, item.items) ? item : { ...item, items };
  return bothMoved ? withDatesOf(next, other) : next;
}

/**
 * A carry-forward is not an edit by the user, so it must not beat one in a merge just because it is newer.
 * The same goes for changes to a date of a repeating todo that the other side completed.
 * Returns both sides ready to merge. The result must be newer than `yieldedAt`, or the
 * outranked copy would win again wherever copies are compared by time alone.
 */
export function settleCarryForward(
  base: TesseraItem | null,
  local: TesseraItem,
  remote: TesseraItem
): { local: TesseraItem; remote: TesseraItem; yieldedAt: number | null } {
  const nextLocal = yieldCarryForward(base, yieldToNextDate(base, local, remote), remote);
  const nextRemote = yieldCarryForward(base, yieldToNextDate(base, remote, local), local);
  const yielded = [nextLocal !== local ? local : null, nextRemote !== remote ? remote : null].flatMap(
    (side) => side?.updatedAt ?? []
  );
  return { local: nextLocal, remote: nextRemote, yieldedAt: yielded.length ? Math.max(...yielded) : null };
}
