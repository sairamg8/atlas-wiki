package app.affine.pro.focus

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar
import java.util.GregorianCalendar
import java.util.TimeZone

/**
 * Atlas: todo reminders ("remind me N minutes before") as OS alarms.
 *
 * The Todos screen only checks reminders while the app is open and in front. The web app hands
 * every upcoming reminder here (`window.TesseraAndroid.syncTaskReminders`, see tessera-module
 * services/native/taskReminderBridge.ts). Each one becomes an AlarmManager alarm that fires
 * [TaskReminderReceiver] even with the app closed or the phone dozing. The list is saved in
 * SharedPreferences so the alarms are re-armed after a reboot or an app update.
 *
 * A reminder with [TaskReminder.everyMin] stays in the list after it rang and is armed again, until the web app drops
 * it or its Done button is pressed. One with [TaskReminder.days] comes again on those days, see [renew]. Pressed
 * buttons work with the app closed: they wait in a queue ([takeActions]) until the web app applies them to the todo.
 */
object TaskReminders {
  private const val TAG = "TaskReminders"
  private const val PREFS = "tessera_task_reminders"
  private const val KEY_LIST = "list"
  private const val KEY_ZONE = "timeZone"
  private const val KEY_ACTIONS = "actions"

  const val SNOOZE_MIN = 10
  const val ACTION_FIRE = "app.affine.pro.focus.TASK_REMINDER"
  const val ACTION_DONE = "app.affine.pro.focus.TASK_REMINDER_DONE"
  const val ACTION_SNOOZE = "app.affine.pro.focus.TASK_REMINDER_SNOOZE"
  const val ACTION_RANG_OUT = "app.affine.pro.focus.TASK_REMINDER_RANG_OUT"
  /** Sent inside the app: [takeActions] has something new. */
  const val ACTION_PRESSED = "app.affine.pro.focus.TASK_REMINDER_PRESSED"
  const val EXTRA_ID = "reminderId"
  const val EXTRA_REMINDER = "reminder"

  // Android may defer inexact alarms. Keep a second deadline while this
  // process is alive and let AlarmManager cover process death and doze.
  private val handler = Handler(Looper.getMainLooper())
  private val pending = mutableMapOf<String, TaskReminder>()
  private val callbacks = mutableMapOf<String, Runnable>()

  /**
   * Replace the whole list with [json] (array of [TaskReminder]). Returns how many of them are taken care of.
   *
   * The list has the alerts of every open todo, also those of the last day. One that is not in it any more belongs to
   * a todo that was completed, moved or deleted: a missed one is dropped, and its notification goes away.
   */
  @Synchronized
  fun sync(ctx: Context, json: String?): Int {
    val now = System.currentTimeMillis()
    val wanted = TaskReminder.parseList(json)
    val previous = load(ctx)
    val known = previous.associateBy { it.id }
    val overdue = mutableListOf<TaskReminder>()
    val next = withNextDates(wanted, now).mapNotNull { r ->
      val old = known[r.id]?.takeIf { it.atMs == r.atMs }
      when {
        r.everyMin <= 0 -> r.takeIf { it.atMs > now }
        // Android held this ring back: show it now.
        old != null && old.nextMs <= now -> r.after(now).also { overdue.add(r) }
        old != null -> r.copy(nextMs = old.nextMs)
        else -> r.after(now)
      }
    }
    val ids = next.mapTo(HashSet()) { it.id }
    val gone = previous.filter { it.id !in ids }
    val isOpen = { id: String -> wanted.any { it.isAnsweredBy(id) } }
    showMissed(ctx, gone.filter { it.everyMin <= 0 && isOpen(it.id) })
    gone.forEach {
      cancel(ctx, it)
      if (it.everyMin > 0) TaskReminderNotification.cancel(ctx, requestCode(ctx, it.id))
    }
    TaskReminderNotification.cancelUnless(ctx, isOpen)
    if (previous != next) store(ctx, next)
    storeZone(ctx)
    overdue.forEach { show(ctx, it) }
    val changed = next.filter { pending[it.id] != it }
    return wanted.size - changed.size + arm(ctx, changed)
  }

  /**
   * Boot / app update: alarms are wiped by the OS, re-arm the saved list. After a time zone change the reminders move
   * along: a todo due at 09:00 is due at 09:00 of the new zone. A snooze ends at the same moment everywhere.
   */
  @Synchronized
  fun restore(ctx: Context): Int {
    val zone = TimeZone.getDefault()
    val savedZone = prefs(ctx).getString(KEY_ZONE, null)
    if (savedZone != null && savedZone != zone.id) {
      val from = TimeZone.getTimeZone(savedZone)
      store(
        ctx,
        load(ctx).map { r -> if (r.isAtItsTime(from.toZoneId())) r.moved { sameLocalTime(it, from, zone) } else r },
      )
      storeZone(ctx)
    }
    renew(ctx)
    showMissed(ctx, load(ctx))
    return arm(ctx, load(ctx))
  }

  /** Adds the next date of the saved reminders that have none left. The web app may not come for months. */
  private fun renew(ctx: Context) {
    val saved = load(ctx)
    val next = withNextDates(saved, System.currentTimeMillis())
    if (next == saved) return
    store(ctx, next)
    val added = next - saved.toSet()
    arm(ctx, added)
    showMissed(ctx, added)
  }

  /**
   * A reminder leaves the saved list when it is shown. One that is still there after its time was never shown: the
   * phone was off, or Android held the alarm back. The web app no longer lists it, so show it here or it is lost.
   */
  private fun showMissed(ctx: Context, reminders: List<TaskReminder>) {
    val now = System.currentTimeMillis()
    reminders.filter { it.nextMs <= now && now - it.nextMs <= MISSED_LIMIT_MS }.forEach { fire(ctx, it.id) }
  }

  /** Both delivery paths consume the same persisted entry exactly once. */
  @Synchronized
  fun fire(ctx: Context, id: String) {
    renew(ctx)
    val now = System.currentTimeMillis()
    val saved = load(ctx)
    val reminder = saved.firstOrNull { it.id == id } ?: return
    if (reminder.nextMs > now) {
      arm(ctx, listOf(reminder))
      return
    }
    cancel(ctx, reminder)
    val again = reminder.after(now)
    store(ctx, saved.mapNotNull { if (it.id == id) again else it })
    if (reminder.everyMin <= 0 || now < reminder.untilMs) show(ctx, reminder)
    if (again != null) arm(ctx, listOf(again))
  }

  /** Done or Snooze on the notification of the reminder in [json]. */
  @Synchronized
  fun press(ctx: Context, json: String, snooze: Boolean) {
    val reminder = TaskReminder.fromJson(JSONObject(json)) ?: return
    val untilMs = System.currentTimeMillis() + SNOOZE_MIN * 60_000L
    val queue = JSONArray(prefs(ctx).getString(KEY_ACTIONS, null) ?: "[]")
    // Snooze on an old notification, after Done on a newer one of the same todo.
    val done = (0 until queue.length()).map { queue.getJSONObject(it) }
      .any { it.optString("action") == "done" && reminder.isAnsweredBy(it.optString("id")) }
    val later = if (snooze && !done) reminder.snoozedUntil(untilMs) else null
    // A carried todo has an alarm for yesterday and one for today: Done ends both.
    val (ended, kept) = load(ctx).partition { it.id == reminder.id || (!snooze && it.isAnsweredBy(reminder.id)) }
    (ended + reminder).forEach {
      TaskReminderNotification.cancel(ctx, requestCode(ctx, it.id))
      cancel(ctx, it)
    }
    store(ctx, kept + listOfNotNull(later))
    if (later != null) arm(ctx, listOf(later))

    val action = JSONObject().put("id", reminder.id).put("action", if (snooze) "snooze" else "done")
    if (snooze) action.put("untilMs", untilMs)
    queue.put(action)
    prefs(ctx).edit().putString(KEY_ACTIONS, queue.toString()).apply()
    ctx.sendBroadcast(Intent(ACTION_PRESSED).setPackage(ctx.packageName))
  }

  /** The pressed buttons since the last call, as a JSON array of {id, action, untilMs}. */
  @Synchronized
  fun takeActions(ctx: Context): String {
    val queue = prefs(ctx).getString(KEY_ACTIONS, null) ?: return "[]"
    prefs(ctx).edit().remove(KEY_ACTIONS).apply()
    return queue
  }

  /** The notification of the reminder in [intent] is gone, see [TaskReminderNotification.show]. */
  fun rangOut(ctx: Context, intent: Intent) {
    val reminder = TaskReminder.fromJson(JSONObject(intent.getStringExtra(EXTRA_REMINDER) ?: return)) ?: return
    TaskReminderNotification.rangOut(ctx, intent, reminder, requestCode(ctx, reminder.id))
  }

  /** It takes the place of the one of an earlier date: Android drops new notifications when an app has 50. */
  private fun show(ctx: Context, reminder: TaskReminder) {
    TaskReminderNotification.cancelUnless(ctx) { it == reminder.id || it.substringBefore('|') != reminder.series }
    TaskReminderNotification.show(ctx, reminder, requestCode(ctx, reminder.id))
  }

  private fun arm(ctx: Context, reminders: List<TaskReminder>): Int {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return 0
    val now = System.currentTimeMillis()
    val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
    var armed = 0
    for (r in reminders) {
      // Past ones are shown by showMissed, or were already past when they arrived (the open Todos screen's job).
      if (r.nextMs <= now) continue
      val pi = pendingIntent(ctx, r)
      try {
        if (exact && r.nextMs > r.atMs) {
          // A dozing phone lets exact alarms through only every 9 minutes or so. Alarm clocks have no such limit.
          val open = TaskReminderNotification.openApp(ctx, requestCode(ctx, r.id))
          am.setAlarmClock(AlarmManager.AlarmClockInfo(r.nextMs, open), pi)
        } else if (exact) {
          am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, r.nextMs, pi)
        } else {
          // Without "Alarms & reminders" access Android may deliver it a few minutes late.
          am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, r.nextMs, pi)
        }
        pending[r.id] = r
        callbacks.remove(r.id)?.let { handler.removeCallbacks(it) }
        if (!exact) {
          val app = ctx.applicationContext
          val task = Runnable { fire(app, r.id) }
          callbacks[r.id] = task
          handler.postDelayed(task, (r.nextMs - System.currentTimeMillis()).coerceAtLeast(0L))
        }
        armed++
      } catch (e: SecurityException) {
        Log.w(TAG, "cannot schedule reminder ${r.id}", e)
      }
    }
    return armed
  }

  private fun cancel(ctx: Context, r: TaskReminder) {
    pending.remove(r.id)
    callbacks.remove(r.id)?.let { handler.removeCallbacks(it) }
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    am.cancel(pendingIntent(ctx, r))
  }

  private fun pendingIntent(ctx: Context, r: TaskReminder): PendingIntent = PendingIntent.getBroadcast(
    ctx,
    requestCode(ctx, r.id),
    Intent(ctx, TaskReminderReceiver::class.java).setAction(ACTION_FIRE).putExtra(EXTRA_ID, r.id),
    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
  )

  private fun requestCode(ctx: Context, id: String): Int =
    TaskReminderCodes.codeOf(prefs(ctx), id) { pending.keys + load(ctx).map { it.id } }

  private fun prefs(ctx: Context): SharedPreferences = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun load(ctx: Context): List<TaskReminder> = TaskReminder.parseList(prefs(ctx).getString(KEY_LIST, null))

  private fun store(ctx: Context, list: List<TaskReminder>) =
    prefs(ctx).edit().putString(KEY_LIST, TaskReminder.listToJson(list)).apply()

  /** The zone the whole saved list is in. */
  private fun storeZone(ctx: Context) = prefs(ctx).edit().putString(KEY_ZONE, TimeZone.getDefault().id).apply()
}

/** The moment when clocks in [to] show what clocks in [from] show at [atMs]. */
internal fun sameLocalTime(atMs: Long, from: TimeZone, to: TimeZone): Long {
  val local = GregorianCalendar(from).apply { timeInMillis = atMs }
  return GregorianCalendar(to).apply {
    clear()
    set(
      local.get(Calendar.YEAR),
      local.get(Calendar.MONTH),
      local.get(Calendar.DAY_OF_MONTH),
      local.get(Calendar.HOUR_OF_DAY),
      local.get(Calendar.MINUTE),
      local.get(Calendar.SECOND),
    )
  }.timeInMillis
}
