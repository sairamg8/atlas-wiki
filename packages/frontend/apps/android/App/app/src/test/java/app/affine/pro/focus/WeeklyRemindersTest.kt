package app.affine.pro.focus

import android.app.AlarmManager
import android.app.Application
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.ZonedDateTime
import java.util.TimeZone
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/**
 * Reminders that come again on days of the week, with the app closed all the time: the web app handed over only the
 * next one of each. The clock of the phone is simulated and goes from alarm to alarm.
 */
@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class, sdk = [34], instrumentedPackages = ["app.affine.pro.focus"])
class WeeklyRemindersTest {
  private val app: Application get() = RuntimeEnvironment.getApplication()
  private val manager get() = app.getSystemService(NotificationManager::class.java)
  private val alarmManager get() = app.getSystemService(Context.ALARM_SERVICE) as AlarmManager
  private val home = TimeZone.getDefault()

  @Before
  fun start() {
    TimeZone.setDefault(TimeZone.getTimeZone("Europe/Berlin"))
    // A Thursday.
    setClock("2026-12-24T08:00")
  }

  @After
  fun reset() {
    TaskReminders.sync(app, "[]")
    TimeZone.setDefault(home)
  }

  private fun ms(local: String) = LocalDateTime.parse(local).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
  private fun setClock(local: String) = assertTrue(SystemClock.setCurrentTimeMillis(ms(local)))
  private fun receive(intent: Intent) = TaskReminderReceiver().onReceive(app, intent)

  private fun reminder(date: String, time: String, days: String = "1111111", change: JSONObject.() -> Unit = {}) =
    JSONObject().put("id", "habit/ws/h/$time|$date|$time|0").put("title", "Medicine").put("body", "Due now")
      .put("atMs", ms("${date}T$time")).put("since", date).put("days", days).apply(change)

  private fun sync(vararg reminders: JSONObject) =
    assertEquals(reminders.size, TaskReminders.sync(app, JSONArray(reminders.toList()).toString()))

  /** Lets the phone go to its next alarm, like Android: the alarm is gone and its intent is delivered. */
  private fun ringNext(): ZonedDateTime {
    val alarm = shadowOf(alarmManager).scheduledAlarms.minBy { it.triggerAtMs }
    assertTrue(SystemClock.setCurrentTimeMillis(alarm.triggerAtMs))
    alarmManager.cancel(alarm.operation!!)
    receive(shadowOf(alarm.operation).savedIntent)
    return Instant.ofEpochMilli(alarm.triggerAtMs).atZone(ZoneId.systemDefault())
  }

  private fun ring(times: Int) = List(times) { ringNext().toLocalDateTime().toString().drop(5) }

  /** The button on the only notification. */
  private fun press(action: Int) =
    receive(shadowOf(manager.activeNotifications.single().notification.actions[action].actionIntent).savedIntent)

  private fun restartPhone() {
    shadowOf(alarmManager).scheduledAlarms.toList().forEach { alarmManager.cancel(it.operation!!) }
    receive(Intent(Intent.ACTION_BOOT_COMPLETED))
  }

  @Test
  fun ringsForMonthsWhenEveryOneIsAnsweredOnTheNotification() {
    val times = listOf("09:00", "14:00", "21:00")
    sync(*times.map { reminder("2026-12-24", it) }.toTypedArray())
    var day = LocalDate.parse("2026-12-24")
    repeat(100) {
      for (time in times) {
        assertEquals(LocalDateTime.parse("${day}T$time"), ringNext().toLocalDateTime())
        press(0)
        assertEquals("Done takes the notification away", 0, manager.activeNotifications.size)
      }
      day = day.plusDays(1)
    }
    val pressed = JSONArray(TaskReminders.takeActions(app))
    assertEquals(300, pressed.length())
    assertEquals("habit/ws/h/21:00|2027-04-02|21:00|0", pressed.getJSONObject(299).getString("id"))
  }

  @Test
  fun aNewRingTakesThePlaceOfTheOneOfTheDayBefore() {
    // Android shows at most 50 notifications of one app and drops the new ones.
    sync(reminder("2026-12-24", "09:00"), reminder("2026-12-24", "21:00"))
    ring(120)
    assertEquals(2, manager.activeNotifications.size)
  }

  @Test
  fun keepsItsFreeDays() {
    sync(reminder("2026-12-24", "09:00", "1111100"))
    assertEquals(
      listOf("12-24T09:00", "12-25T09:00", "12-28T09:00", "12-29T09:00"),
      ring(4),
    )
  }

  @Test
  fun ringsAgainEveryDayUntilTheSameEnd() {
    sync(reminder("2026-12-24", "23:00") { put("everyMin", 20).put("untilMs", ms("2026-12-25T00:00")) })
    assertEquals(
      listOf("12-24T23:00", "12-24T23:20", "12-24T23:40", "12-25T23:00", "12-25T23:20", "12-25T23:40", "12-26T23:00"),
      ring(7),
    )
    press(0)
    assertEquals(listOf("12-27T23:00"), ring(1))
  }

  @Test
  fun snoozeMovesOneDateOnly() {
    sync(reminder("2026-12-24", "09:00"))
    ring(1)
    press(1)
    assertEquals(listOf("12-24T09:10", "12-25T09:00", "12-26T09:00"), ring(3))
  }

  @Test
  fun aDeletedOneThatRangTodayDoesNotComeAgain() {
    sync(reminder("2026-12-24", "09:00"), reminder("2026-12-24", "21:00"))
    ring(1)
    sync(reminder("2026-12-24", "21:00"))
    assertEquals(listOf("12-24T21:00", "12-25T21:00"), ring(2))
    sync()
    assertEquals(0, shadowOf(alarmManager).scheduledAlarms.size)
  }

  @Test
  fun aBrokenDateDoesNotStopTheOthers() {
    sync(
      reminder("2026-12-24", "09:00"),
      reminder("2026-12-24", "09:00").put("id", "a|2026-02-31|09:00|0"),
    )
    assertEquals(listOf("12-24T09:00", "12-24T09:00", "12-25T09:00"), ring(3))
  }

  @Test
  fun followsTheClockIntoAnotherTimeZone() {
    sync(reminder("2026-12-24", "09:00"))
    ring(2)
    TimeZone.setDefault(TimeZone.getTimeZone("America/New_York"))
    receive(Intent(Intent.ACTION_TIMEZONE_CHANGED))
    // It was 03:00 there when 25 December rang.
    assertEquals(listOf("12-26T09:00", "12-27T09:00"), ring(2))
  }

  @Test
  fun aDailyTodoThatStartsInTwoMonthsWaitsUntilThen() {
    sync(reminder("2027-02-20", "09:00"), reminder("2026-12-24", "21:00", "0001000"))
    assertEquals(List(9) { "21:00" } + "09:00", ring(10).map { it.drop(6) })
    assertEquals("02-21T09:00", ring(1).single())
  }

  @Test
  fun aClockThatWasAYearAheadDoesNotEndIt() {
    // Made while the clock was wrong. It is right again when the alarm of 24 December comes.
    val wrong = reminder("2028-01-11", "09:00")
    sync(reminder("2026-12-24", "09:00"), wrong)
    assertEquals(listOf("12-24T09:00", "12-25T09:00", "12-26T09:00"), ring(3))
  }

  @Test
  fun aNumberStaysWhileItsAlarmOrItsNotificationCanBeThere() {
    val prefs = app.getSharedPreferences("codes", Context.MODE_PRIVATE)
    fun codeOf(id: String) = TaskReminderCodes.codeOf(prefs, id) { setOf("next year") }
    val nextYear = codeOf("next year")
    for (i in 1..1000) {
      val code = codeOf("$i")
      if (i > 1) assertEquals(code - 1, codeOf("${i - 1}"))
    }
    assertEquals(nextYear, codeOf("next year"))
    assertTrue(JSONObject(prefs.getString("requestCodes", "")!!).length() <= TaskReminder.MAX * 2)
  }

  @Test
  fun goesOnAfterThePhoneWasOffForTwoWeeks() {
    sync(reminder("2026-12-24", "09:00"))
    setClock("2027-01-08T10:00")
    restartPhone()
    // Today's is an hour late, those before it are too old to show.
    assertEquals("Due at 09:00", shadowOf(manager.activeNotifications.single().notification).contentText.toString())
    assertEquals(listOf("01-09T09:00"), ring(1))
  }

  @Test
  fun theListOfTheAppCanArriveJustAfterTheRing() {
    sync(reminder("2026-12-24", "09:00"))
    setClock("2026-12-24T09:00:01")
    TaskReminders.sync(app, JSONArray(listOf(reminder("2026-12-24", "09:00"))).toString())
    assertEquals(1, manager.activeNotifications.size)
    assertEquals(listOf("12-25T09:00"), ring(1))
  }
}
