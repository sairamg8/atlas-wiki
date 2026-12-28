package app.affine.pro.focus

import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.time.DateTimeException
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** One todo reminder, as the web app hands it over (tessera-module services/taskReminders.ts). */
internal data class TaskReminder(
  val id: String,
  val atMs: Long,
  val title: String,
  val body: String,
  /** Minutes between rings, counted from [atMs]; 0 = ring once. */
  val everyMin: Int = 0,
  /** End of the repeated rings. */
  val untilMs: Long = 0L,
  /** When it rings next. Moves on with every ring. */
  val nextMs: Long = atMs,
  /** Done on an alert of this date or a later one also ends this reminder. Empty = the date in [id]. */
  val since: String = "",
  /** The tone picked in the Todos settings. */
  val tone: String = "",
  /** Seven times 0 or 1, Monday first: it comes again on the next of these days, see [withNextDates]. Or empty. */
  val days: String = "",
) {
  /** This reminder set to its first ring after [now], or null when there is none left. */
  fun after(now: Long): TaskReminder? {
    if (atMs > now) return copy(nextMs = atMs)
    if (everyMin <= 0) return null
    val every = everyMin * 60_000L
    val next = atMs + ((now - atMs) / every + 1) * every
    return if (next < untilMs) copy(nextMs = next) else null
  }

  /**
   * Quiet until [ms]. Null when the alert of the todo's next date or the habit's next time comes first. A habit rings
   * until midnight; one that is snoozed past it still rings once, as in core modules/habits/alerts.ts.
   */
  fun snoozedUntil(ms: Long): TaskReminder? = when {
    everyMin <= 0 || ms < untilMs -> copy(atMs = ms, nextMs = ms)
    id.startsWith("habit/") && isAfterItsDate(untilMs) ->
      copy(atMs = ms, nextMs = ms, untilMs = ms + everyMin * 60_000L)
    else -> null
  }

  /** True from midnight after the date in [id] on. An earlier end is the next time of the habit. */
  private fun isAfterItsDate(ms: Long): Boolean = try {
    val date = LocalDate.parse(id.split('|').getOrElse(1) { "" })
    Instant.ofEpochMilli(ms).atZone(ZoneId.systemDefault()).toLocalDate() > date
  } catch (_: DateTimeException) {
    false
  }

  /** True when Done on the reminder [doneId] also answers this one. An id starts with "todo|date|". */
  fun isAnsweredBy(doneId: String): Boolean {
    if (id == doneId) return true
    val own = id.split('|')
    val done = doneId.split('|')
    return own.size > 1 && done.size > 1 && own[0] == done[0] && since.ifEmpty { own[1] } <= done[1]
  }

  /**
   * The text to show at [now]. "Due now" and "Due in 10 min" are wrong in a late one: "Due at 09:00", with the day if
   * that is not today. An id starts with "todo|date|time|".
   */
  fun textAt(now: Long): String {
    if (now - atMs <= LATE_MS) return body
    val parts = id.split('|')
    if (parts.size < 3) return body
    return try {
      val date = LocalDate.parse(parts[1])
      val today = Instant.ofEpochMilli(now).atZone(ZoneId.systemDefault()).toLocalDate()
      val day = if (date == today) "" else date.format(DateTimeFormatter.ofPattern("d MMM "))
      "Due ${day}at ${parts[2]}"
    } catch (_: DateTimeException) {
      body
    }
  }

  /** False after Snooze: it no longer rings at the time in its id, "todo|date|time|lead", read in [zone]. */
  fun isAtItsTime(zone: ZoneId): Boolean {
    val parts = id.split('|')
    val lead = parts.getOrNull(3)?.toLongOrNull() ?: return true
    return try {
      val due = LocalDate.parse(parts[1]).atTime(LocalTime.parse(parts[2])).atZone(zone)
      atMs == due.toInstant().toEpochMilli() - lead * 60_000L
    } catch (_: DateTimeException) {
      true
    }
  }

  /** With all its times changed by [move]. */
  fun moved(move: (Long) -> Long): TaskReminder =
    copy(atMs = move(atMs), untilMs = if (everyMin > 0) move(untilMs) else untilMs, nextMs = move(nextMs))

  fun toJson(): JSONObject = JSONObject()
    .put("id", id)
    .put("atMs", atMs)
    .put("title", title)
    .put("body", body)
    .put("everyMin", everyMin)
    .put("untilMs", untilMs)
    .put("nextMs", nextMs)
    .put("since", since)
    .put("tone", tone)
    .put("days", days)

  companion object {
    /** 200 todos and 200 habits, see services/taskReminders.ts. Android allows 500 alarms for one app. */
    const val MAX = 400
    private const val LATE_MS = 60_000L
    private val DAYS = Regex("(?=.*1)[01]{7}")

    fun fromJson(o: JSONObject): TaskReminder? {
      val id = o.optString("id")
      val atMs = o.optLong("atMs", 0L)
      if (id.isEmpty() || atMs <= 0L) return null
      return TaskReminder(
        id,
        atMs,
        o.optString("title", "Todo reminder"),
        o.optString("body", ""),
        o.optInt("everyMin", 0),
        o.optLong("untilMs", 0L),
        o.optLong("nextMs", atMs),
        o.optString("since", ""),
        o.optString("tone", ""),
        o.optString("days", "").takeIf(DAYS::matches) ?: "",
      )
    }

    fun parseList(json: String?): List<TaskReminder> {
      if (json.isNullOrBlank()) return emptyList()
      return try {
        val arr = JSONArray(json)
        (0 until minOf(arr.length(), MAX)).mapNotNull { i -> arr.optJSONObject(i)?.let(::fromJson) }
      } catch (e: Exception) {
        Log.w("TaskReminder", "bad reminder list", e)
        emptyList()
      }
    }

    fun listToJson(list: List<TaskReminder>): String =
      JSONArray().apply { list.forEach { put(it.toJson()) } }.toString()
  }
}
