package app.affine.pro.focus

import android.app.AlarmManager
import android.app.Application
import android.app.ForegroundServiceStartNotAllowedException
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.provider.Settings
import java.time.Duration
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.TimeZone
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ServiceController
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowLooper
import org.robolectric.shadows.ShadowSystemClock

/** Reminders, the focus timer and the break alarm, through the same intents Android and the web app send. */
@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class, sdk = [34])
class AlarmsTest {
  private val app: Application get() = RuntimeEnvironment.getApplication()
  private val alarms get() = shadowOf(app.getSystemService(Context.ALARM_SERVICE) as AlarmManager)
  private val zone = TimeZone.getDefault()

  @Before
  fun homeZone() = TimeZone.setDefault(TimeZone.getTimeZone("Asia/Kolkata"))

  @After
  fun reset() {
    TaskReminders.sync(app, "[]")
    TimeZone.setDefault(zone)
    focus?.destroy()
  }

  private fun receive(action: String) = TaskReminderReceiver().onReceive(app, Intent(action))
  private fun alarmTimes() = alarms.scheduledAlarms.map { it.triggerAtMs }

  /** A restart of the phone drops every alarm and the app's process. */
  private fun restartPhone() {
    focus?.destroy()
    focus = null
    alarms.scheduledAlarms.toList().forEach { alarm ->
      app.getSystemService(AlarmManager::class.java).cancel(alarm.operation!!)
    }
    while (shadowOf(app).nextStartedService != null) Unit
    receive(Intent.ACTION_BOOT_COMPLETED)
    shadowOf(app).nextStartedService?.let { deliver(it) }
  }

  private var focus: ServiceController<TesseraFocusService>? = null
  private var startId = 0

  private fun deliver(intent: Intent): TesseraFocusService {
    val controller = focus ?: Robolectric.buildService(TesseraFocusService::class.java).create().also { focus = it }
    controller.get().onStartCommand(intent, 0, ++startId)
    return controller.get()
  }

  private fun send(action: String, extras: Intent.() -> Unit = {}) =
    deliver(Intent(app, TesseraFocusService::class.java).setAction(action).apply(extras))

  private fun startFocus(endsAt: Long) = send(TesseraFocusService.ACTION_UPDATE) {
    putExtra(TesseraFocusService.EXTRA_RUNNING, true)
    putExtra(TesseraFocusService.EXTRA_TITLE, "Write report")
    putExtra(TesseraFocusService.EXTRA_ENDS_AT, endsAt)
    putExtra(TesseraFocusService.EXTRA_REMAINING_SEC, 1500)
  }

  private fun timer() = app.getSharedPreferences(TesseraFocusService.TIMER_STATE_PREFS, Context.MODE_PRIVATE)

  @Test
  fun aReminderKeepsItsLocalTimeInAnotherTimeZone() {
    val day = LocalDate.now().plusDays(3)
    fun nineIn(id: String) = day.atTime(LocalTime.of(9, 0)).atZone(ZoneId.of(id)).toInstant().toEpochMilli()
    val lead = Duration.ofMinutes(10).toMillis()
    val reminder = JSONObject().put("id", "a").put("title", "Report").put("body", "Due in 10 min (09:00)")
      .put("atMs", nineIn("Asia/Kolkata") - lead)
    TaskReminders.sync(app, JSONArray().put(reminder).toString())
    assertEquals(listOf(nineIn("Asia/Kolkata") - lead), alarmTimes())

    TimeZone.setDefault(TimeZone.getTimeZone("Europe/London"))
    receive(Intent.ACTION_TIMEZONE_CHANGED)
    assertEquals(listOf(nineIn("Europe/London") - lead), alarmTimes())

    // The phone was off during the flight, so it only hears about the restart.
    TimeZone.setDefault(TimeZone.getTimeZone("America/New_York"))
    restartPhone()
    assertEquals(listOf(nineIn("America/New_York") - lead), alarmTimes())
  }

  @Test
  fun aSnoozedReminderRingsAtTheSameMomentInAnotherTimeZone() {
    val day = LocalDate.now().plusDays(3)
    val snoozedTo = day.atTime(LocalTime.of(9, 20)).atZone(ZoneId.of("Asia/Kolkata")).toInstant().toEpochMilli()
    // Snoozed on the notification, and the same one as the web app hands it over.
    for (id in listOf("a|$day|09:00|10", "a|$day|09:00|10|snoozed$snoozedTo")) {
      TimeZone.setDefault(TimeZone.getTimeZone("Asia/Kolkata"))
      val reminder = JSONObject().put("id", id).put("title", "Report").put("atMs", snoozedTo)
      TaskReminders.sync(app, JSONArray().put(reminder).toString())
      TimeZone.setDefault(TimeZone.getTimeZone("Europe/London"))
      receive(Intent.ACTION_TIMEZONE_CHANGED)
      assertEquals(listOf(snoozedTo), alarmTimes())
    }
  }

  @Test
  fun aLateReminderSaysWhenTheTodoWasDue() {
    // The phone was off at the due time.
    fun missed(due: LocalDateTime) {
      val atMs = due.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
      val reminder = JSONObject().put("id", "a|${due.toLocalDate()}|${due.toLocalTime()}|0").put("title", "Report")
        .put("body", "Due now").put("atMs", atMs)
      app.getSharedPreferences("tessera_task_reminders", Context.MODE_PRIVATE).edit()
        .putString("list", JSONArray().put(reminder).toString()).commit()
      restartPhone()
    }
    val due = LocalDateTime.now().minusHours(3).truncatedTo(ChronoUnit.MINUTES)
    missed(due)
    val day = if (due.toLocalDate() == LocalDate.now()) "" else due.format(DateTimeFormatter.ofPattern("d MMM "))
    val shown = shadowOf(app.getSystemService(NotificationManager::class.java)).allNotifications
    assertEquals(listOf("Due ${day}at ${due.toLocalTime()}"), shown.map { shadowOf(it).contentText.toString() })
  }

  @Test
  fun aReminderRingsFor45SecondsAndThenStaysQuietly() {
    val manager = app.getSystemService(NotificationManager::class.java)
    fun shown() = manager.activeNotifications.single().notification
    fun ring(id: String) {
      val reminder = JSONObject().put("id", id).put("title", "Report").put("body", "Due now")
        .put("atMs", System.currentTimeMillis() - 1000)
      app.getSharedPreferences("tessera_task_reminders", Context.MODE_PRIVATE).edit()
        .putString("list", JSONArray().put(reminder).toString()).commit()
      TaskReminders.fire(app, id)
    }
    // Android removes the notification, and tells the app the same way as when the user swipes it off.
    fun remove() {
      val gone = shown()
      manager.cancelAll()
      TaskReminderReceiver().onReceive(app, shadowOf(gone.deleteIntent).savedIntent)
    }

    ring("a")
    assertTrue("the sound repeats", shown().flags and Notification.FLAG_INSISTENT != 0)
    assertEquals(45_000L, shown().timeoutAfter)
    ShadowSystemClock.advanceBy(Duration.ofSeconds(45))
    remove()
    assertEquals("Report", shadowOf(shown()).contentTitle.toString())
    assertEquals("quiet", 0, shown().flags and Notification.FLAG_INSISTENT)
    assertEquals("stays", 0L, shown().timeoutAfter)
    assertEquals(2, shown().actions.size)

    ring("b")
    ShadowSystemClock.advanceBy(Duration.ofSeconds(20))
    manager.cancelAll()
    ring("b")
    ShadowSystemClock.advanceBy(Duration.ofSeconds(20))
    remove()
    assertEquals("swiped off while it rang", 0, manager.activeNotifications.size)
  }

  @Test
  fun aCompletedTodoTakesItsNotificationAlong() {
    val manager = app.getSystemService(NotificationManager::class.java)
    val at = System.currentTimeMillis() - 1000
    fun reminder(todo: String) = JSONObject().put("id", "$todo|2026-12-24|09:00|0").put("title", todo).put("atMs", at)
    fun list(vararg todos: String) = JSONArray().apply { todos.forEach { put(reminder(it)) } }.toString()
    fun shown() = manager.activeNotifications.map { shadowOf(it.notification).contentTitle.toString() }
    // All were due while the phone was off. One of them was completed on the computer.
    app.getSharedPreferences("tessera_task_reminders", Context.MODE_PRIVATE).edit()
      .putString("list", list("a", "b", "done")).commit()
    assertEquals(2, TaskReminders.sync(app, list("a", "b")))
    assertEquals(setOf("a", "b"), shown().toSet())
    // Nobody can press Snooze on the notification of a completed todo.
    TaskReminders.sync(app, list("b"))
    assertEquals(listOf("b"), shown())
  }

  @Test
  fun aReminderRingsWithTheToneOfTheTodosSettings() {
    val manager = app.getSystemService(NotificationManager::class.java)
    fun channel(tone: String): NotificationChannel {
      val reminder = JSONObject().put("id", "a").put("title", "Report").put("atMs", System.currentTimeMillis() - 1000)
        .put("tone", tone)
      app.getSharedPreferences("tessera_task_reminders", Context.MODE_PRIVATE).edit()
        .putString("list", JSONArray().put(reminder).toString()).commit()
      TaskReminders.fire(app, "a")
      return manager.notificationChannels.single { it.id.startsWith("tessera_todo_reminders") }
        .also { assertEquals(it.id, manager.activeNotifications.single().notification.channelId) }
    }
    // The channel of an older version, turned down by the user in Android's settings.
    manager.createNotificationChannel(
      NotificationChannel("tessera_todo_reminders", "Todo reminders", NotificationManager.IMPORTANCE_DEFAULT),
    )
    val bowl = channel("bowl")
    assertEquals("android.resource://${app.packageName}/raw/tone_bowl", bowl.sound.toString())
    assertEquals(NotificationManager.IMPORTANCE_DEFAULT, bowl.importance)
    assertTrue(channel("kalimba").sound.toString().endsWith("tone_kalimba"))
    for (melody in listOf("lightly", "miniature", "on_the_way", "gentle")) {
      assertTrue(channel(melody).sound.toString().endsWith("tone_$melody"))
      val focusSound = FocusToneSynth.melody(app, melody)!!.lastPathSegment!!.toInt()
      assertEquals("tone_$melody", app.resources.getResourceEntryName(focusSound))
    }
    assertNull(FocusToneSynth.melody(app, "chime"))
    assertTrue("an own sound file cannot be used", channel("custom").sound.toString().endsWith("tone_chime"))
    // "Device Default Alarm": the alarm sound of the phone, also after the user picks another one there.
    assertEquals(Settings.System.DEFAULT_ALARM_ALERT_URI, channel("system").sound)
  }

  @Test
  fun aRunningFocusSurvivesARestartOfThePhone() {
    val endsAt = System.currentTimeMillis() + 25 * 60_000
    startFocus(endsAt)
    assertEquals(listOf(endsAt), alarmTimes())
    restartPhone()
    assertEquals(listOf(endsAt), alarmTimes())
    assertTrue("countdown is shown again", timer().getBoolean("running", false))
  }

  @Test
  fun aFocusGoesOnAfterAndroidKilledTheApp() {
    val endsAt = System.currentTimeMillis() + 25 * 60_000
    startFocus(endsAt)
    // The system starts the service again without an intent, and Android 12+ may refuse the foreground.
    val restarted = Robolectric.buildService(TesseraFocusService::class.java).create().also { focus = it }
    shadowOf(restarted.get()).setThrowInStartForeground(ForegroundServiceStartNotAllowedException("in background"))
    restarted.get().onStartCommand(null, 0, ++startId)
    restarted.destroy()
    focus = null

    assertEquals("still rings at the end", listOf(endsAt), alarmTimes())
    assertTrue(timer().getBoolean("running", false))
    val shown = shadowOf(app.getSystemService(NotificationManager::class.java)).allNotifications
    assertEquals(listOf("Write report"), shown.map { shadowOf(it).contentTitle.toString() })
  }

  @Test
  fun aBreakAlarmSurvivesARestartOfThePhone() {
    val endsAt = System.currentTimeMillis() + 5 * 60_000
    send(TesseraFocusService.ACTION_SCHEDULE_BREAK) { putExtra(TesseraFocusService.EXTRA_ENDS_AT, endsAt) }
    assertEquals(listOf(endsAt), alarmTimes())
    restartPhone()
    assertEquals(listOf(endsAt), alarmTimes())

    send(TesseraFocusService.ACTION_CANCEL_BREAK)
    restartPhone()
    assertEquals(emptyList<Long>(), alarmTimes())
  }

  @Test
  fun theToneTestLeavesNoNotificationBehind() {
    val service = send(TesseraFocusService.ACTION_PREVIEW_ALARM) {
      putExtra(TesseraFocusService.EXTRA_ALARM_VOLUME, 50)
      putExtra(TesseraFocusService.EXTRA_STARTED_AS_FOREGROUND, true)
    }
    send(TesseraFocusService.ACTION_UPDATE_ALARM_VOLUME) { putExtra(TesseraFocusService.EXTRA_ALARM_VOLUME, 60) }
    ShadowLooper.idleMainLooper(11, TimeUnit.SECONDS)
    assertTrue(shadowOf(service).isForegroundStopped)
    assertTrue(shadowOf(service).isStoppedBySelf)
  }
}
