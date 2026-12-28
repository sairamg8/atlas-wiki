package app.affine.pro.focus

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

class TaskReminderTest {
  private val min = 60_000L
  private val start = 1_000 * min
  private val once = TaskReminder("a", start, "Medicine", "Due now")
  private val ringing = once.copy(everyMin = 5, untilMs = start + 60 * min)

  @Test
  fun aSingleReminderRingsOnce() {
    assertEquals(start, once.after(start - 1)?.nextMs)
    assertNull(once.after(start))
  }

  @Test
  fun aRepeatedReminderKeepsItsRhythm() {
    assertEquals(start, ringing.after(start - min)?.nextMs)
    assertEquals(start + 5 * min, ringing.after(start)?.nextMs)
    // Late, for example after the phone was off: back on the 5-minute marks, not 5 minutes from now.
    assertEquals(start + 15 * min, ringing.after(start + 12 * min)?.nextMs)
  }

  @Test
  fun aRepeatedReminderStopsAtItsEnd() {
    assertEquals(start + 55 * min, ringing.after(start + 54 * min)?.nextMs)
    assertNull(ringing.after(start + 55 * min))
    assertNull(ringing.after(start + 90 * min))
  }

  @Test
  fun snoozeStartsTheRhythmAgainLater() {
    val snoozed = ringing.snoozedUntil(start + 12 * min)!!
    assertEquals(start + 12 * min, snoozed.nextMs)
    assertEquals(start + 17 * min, snoozed.after(start + 12 * min)?.nextMs)
    assertNull(ringing.snoozedUntil(start + 60 * min))
    assertEquals(start + 12 * min, once.snoozedUntil(start + 12 * min)?.nextMs)
  }

  @Test
  fun aHabitSnoozedPastMidnightRingsOnce() {
    val midnight = LocalDate.parse("2026-12-25").atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()
    val id = "habit/ws/h/23:55|2026-12-24|23:55|0|every30"
    val habit = TaskReminder(id, midnight - 5 * min, "Medicine", "Due now", everyMin = 30, untilMs = midnight)
    val snoozed = habit.snoozedUntil(midnight + 5 * min)!!
    assertEquals(midnight + 5 * min, snoozed.nextMs)
    assertNull(snoozed.after(midnight + 5 * min))
    // Snoozed again when that ring is over: once more.
    val again = snoozed.snoozedUntil(midnight + 36 * min)!!
    assertEquals(midnight + 36 * min, again.nextMs)
    assertNull(again.after(midnight + 36 * min))
    // Until 23:59 because the habit has another time then: that one takes over.
    assertNull(habit.copy(untilMs = midnight - min).snoozedUntil(midnight + 5 * min))
  }

  @Test
  fun aLateReminderSaysWhenTheTodoWasDue() {
    val due = LocalDateTime.parse("2026-12-26T22:00").atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
    val reminder = TaskReminder("a|2026-12-26|22:00|5", due - 5 * min, "Dentist", "Due in 5 min (22:00)")
    assertEquals("Due in 5 min (22:00)", reminder.textAt(due - 5 * min))
    assertEquals("Due at 22:00", reminder.textAt(due + 30 * min))
    val day = LocalDate.parse("2026-12-26").format(DateTimeFormatter.ofPattern("d MMM"))
    assertEquals("Due $day at 22:00", reminder.textAt(due + 600 * min))
    // An id without a date keeps its text.
    assertEquals("Due now", once.textAt(start + 60 * min))
  }

  private fun alarm(date: String, since: String = "", todo: String = "a") =
    TaskReminder("$todo|$date|22:00|0", start, "Medicine", "Due now", since = since)

  @Test
  fun doneEndsAllAlarmsOfACarriedTodo() {
    val yesterday = alarm("2027-01-14", "2027-01-14")
    val today = alarm("2027-01-15", "2027-01-14")
    assertTrue(today.isAnsweredBy(yesterday.id))
    assertTrue(yesterday.isAnsweredBy(today.id))
    // A snooze gives the reminder another id when the web app hands it over again.
    assertTrue(today.isAnsweredBy(yesterday.id + "|every5|snoozed99"))
  }

  @Test
  fun doneKeepsLaterDatesAndOtherTodos() {
    val done = alarm("2027-01-14", "2027-01-14").id
    // The next date of a daily todo, or the new date of one that was moved.
    assertFalse(alarm("2027-01-15", "2027-01-15").isAnsweredBy(done))
    assertFalse(alarm("2027-01-15", "2027-01-14", todo = "b").isAnsweredBy(done))
  }

  @Test
  fun remindersSavedByAnOlderVersionCountByTheirOwnDate() {
    val done = alarm("2027-01-14").id
    assertTrue(alarm("2027-01-14").isAnsweredBy(done))
    assertTrue(alarm("2027-01-13").isAnsweredBy(done))
    assertFalse(alarm("2027-01-15").isAnsweredBy(done))
    // An id without a date answers only itself.
    assertTrue(once.isAnsweredBy("a"))
    assertFalse(once.isAnsweredBy("b"))
    assertFalse(once.isAnsweredBy(done))
  }

  @Test
  fun aTimeZoneChangeMovesTheWholeRhythm() {
    val moved = ringing.after(start)!!.moved { it + 90 * min }
    assertEquals(listOf(90 * min, 95 * min, 150 * min), listOf(moved.atMs, moved.nextMs, moved.untilMs).map { it - start })
    assertEquals(start + 100 * min, moved.after(start + 95 * min)?.nextMs)
  }
}
