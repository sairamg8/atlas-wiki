package app.affine.pro.focus

import android.util.Log
import java.time.DateTimeException
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.temporal.ChronoUnit

/** Phone off for days: only what came due in the last day is still worth showing. */
internal const val MISSED_LIMIT_MS = 24L * 60 * 60 * 1000

/**
 * The next date of a reminder is at most a week and an early tick after the last one. One further off was made while
 * the clock of the phone was wrong, unless the reminder starts there.
 */
private const val MAX_AHEAD_MS = 15 * MISSED_LIMIT_MS

/** An id is "todo|date|time|lead...". */
internal val TaskReminder.series get() = id.substringBefore('|')
private val TaskReminder.date get() = id.split('|').getOrElse(1) { "" }

/** The same reminder on another date, at the same local time. */
private fun TaskReminder.on(day: LocalDate, zone: ZoneId): TaskReminder {
  val parts = id.split('|')
  val due = day.atTime(LocalTime.parse(parts[2])).atZone(zone).toInstant().toEpochMilli()
  val start = due - parts[3].toLong() * 60_000L
  val moved = ChronoUnit.DAYS.between(LocalDate.parse(parts[1]), day)
  val until = Instant.ofEpochMilli(untilMs).atZone(zone).plusDays(moved).toInstant().toEpochMilli()
  return copy(
    id = (listOf(parts[0], "$day") + parts.drop(2).filterNot { it.startsWith("snoozed") }).joinToString("|"),
    atMs = start,
    untilMs = if (everyMin > 0) until else 0L,
    nextMs = start,
    since = "$day",
  )
}

/** The next date of a series, and one that passed while the phone was off. */
private fun datesAfter(last: TaskReminder, now: Long): List<TaskReminder> {
  val zone = ZoneId.systemDefault()
  val oldest = now - MISSED_LIMIT_MS
  val dates = generateSequence(Instant.ofEpochMilli(oldest).atZone(zone).toLocalDate()) { it.plusDays(1) }
    .filter { last.days[it.dayOfWeek.value - 1] == '1' }
    .map { last.on(it, zone) }
  // What is more than a day late is not shown any more.
  val missed = dates.takeWhile { it.atMs <= now }.filter { it.atMs > oldest && it.atMs > last.atMs }
  return missed.toList() + dates.first { it.atMs > now }
}

/**
 * [list] with the next date of every reminder that repeats on days of the week and has no coming one. The web app hands
 * over only the next one of each, and the phone makes those after it, so they ring when Atlas is not opened for months.
 */
internal fun withNextDates(list: List<TaskReminder>, now: Long): List<TaskReminder> =
  list.groupBy { it.series }.values.flatMap { all ->
    val own = all.sortedBy { it.date }
    val last = own.findLast { it.days.isNotEmpty() && it.atMs <= now }
    val isComing = own.withIndex().any { (i, r) -> r.atMs > now && (i == 0 || r.atMs <= now + MAX_AHEAD_MS) }
    if (last == null || isComing) return@flatMap own
    val next = try {
      datesAfter(last, now)
    } catch (e: DateTimeException) {
      Log.w("TaskReminder", "bad date in ${last.id}", e)
      return@flatMap own
    }
    own.filter { it === last || (it.nextMs > now - MISSED_LIMIT_MS && it.atMs <= now) } + next
  }
