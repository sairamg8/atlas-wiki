package app.affine.pro.focus

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.net.Uri
import android.os.Bundle
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import app.affine.pro.MainActivity
import app.affine.pro.R

/** The notification of a todo reminder, with its Done and Snooze buttons. */
internal object TaskReminderNotification {
  private const val TAG = "TaskReminders"
  private const val CHANNEL_ID = "tessera_todo_reminders"
  private const val RING_MS = 45_000L
  private const val EXTRA_RINGS_UNTIL = "ringsUntil"

  /**
   * Rings for [RING_MS], or until the user opens the notifications or answers. [code] identifies the notification: a
   * repeated ring takes the place of the last one.
   *
   * Android repeats the sound until the notification goes away, so it is removed after [RING_MS] and shown again without
   * sound ([rangOut]). An alarm of our own to end the sound could come minutes late on a dozing phone.
   */
  fun show(ctx: Context, reminder: TaskReminder, code: Int) {
    val rangOut = Intent(ctx, TaskReminderReceiver::class.java)
      .setAction(TaskReminders.ACTION_RANG_OUT)
      .putExtra(TaskReminders.EXTRA_REMINDER, reminder.toJson().toString())
      .putExtra(EXTRA_RINGS_UNTIL, SystemClock.elapsedRealtime() + RING_MS)
    val flags = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    post(ctx, reminder, code) {
      setTimeoutAfter(RING_MS)
      setDeleteIntent(PendingIntent.getBroadcast(ctx, code, rangOut, flags))
      build().apply { this.flags = this.flags or Notification.FLAG_INSISTENT }
    }
  }

  /** The notification was removed: by Android after [RING_MS], or before that by the user, who has seen it. */
  fun rangOut(ctx: Context, intent: Intent, reminder: TaskReminder, code: Int) {
    if (SystemClock.elapsedRealtime() < intent.getLongExtra(EXTRA_RINGS_UNTIL, 0L)) return
    post(ctx, reminder, code) { setSilent(true).build() }
  }

  private fun post(
    ctx: Context,
    reminder: TaskReminder,
    code: Int,
    finish: NotificationCompat.Builder.() -> Notification,
  ) {
    val text = reminder.textAt(System.currentTimeMillis())
    val notification = NotificationCompat.Builder(ctx, ensureChannel(ctx, reminder.tone))
      .setSmallIcon(R.drawable.ic_stat_tessera)
      .setContentTitle(reminder.title)
      .setContentText(text)
      .addExtras(Bundle().apply { putString(TaskReminders.EXTRA_ID, reminder.id) })
      .setStyle(NotificationCompat.BigTextStyle().bigText(text))
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setDefaults(NotificationCompat.DEFAULT_ALL)
      .setAutoCancel(true)
      // A missed one says how long ago it was due instead of "now".
      .setWhen(reminder.nextMs)
      .setShowWhen(true)
      .setContentIntent(openApp(ctx, code))
      .addAction(0, "Done", press(ctx, TaskReminders.ACTION_DONE, reminder, code))
      .addAction(0, "Snooze ${TaskReminders.SNOOZE_MIN} min", press(ctx, TaskReminders.ACTION_SNOOZE, reminder, code))
      .finish()
    try {
      NotificationManagerCompat.from(ctx).notify(code, notification)
    } catch (e: SecurityException) {
      // POST_NOTIFICATIONS not granted (Android 13+): nothing to show.
      Log.w(TAG, "notification permission missing", e)
    }
  }

  /** Removes the notifications of all reminders whose id is not [open]. */
  fun cancelUnless(ctx: Context, open: (String) -> Boolean) =
    ctx.getSystemService(NotificationManager::class.java).activeNotifications.forEach {
      val id = it.notification.extras.getString(TaskReminders.EXTRA_ID)
      if (id != null && !open(id)) cancel(ctx, it.id)
    }

  fun cancel(ctx: Context, code: Int) = NotificationManagerCompat.from(ctx).cancel(code)

  fun openApp(ctx: Context, code: Int): PendingIntent = PendingIntent.getActivity(
    ctx,
    code,
    Intent(ctx, MainActivity::class.java)
      .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),
    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
  )

  private fun press(ctx: Context, action: String, reminder: TaskReminder, code: Int): PendingIntent =
    PendingIntent.getBroadcast(
      ctx,
      code,
      Intent(ctx, TaskReminderReceiver::class.java)
        .setAction(action)
        .putExtra(TaskReminders.EXTRA_REMINDER, reminder.toJson().toString()),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

  /** False when the user turned off the todo reminders in Android's settings. */
  fun channelAllowed(ctx: Context): Boolean =
    channels(ctx).none { it.importance == NotificationManager.IMPORTANCE_NONE }

  private fun channels(ctx: Context) = ctx.getSystemService(NotificationManager::class.java)
    .notificationChannels.filter { it.id.startsWith(CHANNEL_ID) }

  /**
   * Android never changes the sound of a channel, so every tone has a channel of its own. Only the one in use is kept.
   * The tones are in res/raw: made with [FocusToneSynth], or recorded. "system" is the alarm sound of the phone. An own
   * sound file rings as the chime: Android plays the sound of a channel, and it cannot read the files of this app.
   */
  private fun ensureChannel(ctx: Context, tone: String): String {
    val known = tone == "system" || ctx.resources.getIdentifier("tone_$tone", "raw", ctx.packageName) != 0
    val sound = "tone_${if (known) tone else "chime"}"
    val id = "${CHANNEL_ID}_$sound"
    val old = channels(ctx)
    if (old.any { it.id == id }) return id
    // The user may have turned the reminders off or down.
    val importance = old.firstOrNull()?.importance ?: NotificationManager.IMPORTANCE_HIGH
    val ch = NotificationChannel(id, "Todo reminders", importance)
    ch.description = "Reminders before a todo is due"
    ch.setSound(
      if (tone == "system") {
        Settings.System.DEFAULT_ALARM_ALERT_URI
      } else {
        Uri.parse("android.resource://${ctx.packageName}/raw/$sound")
      },
      AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build(),
    )
    // One short pulse every 4 seconds while it rings.
    ch.vibrationPattern = longArrayOf(0, 180, 3820)
    val nm = ctx.getSystemService(NotificationManager::class.java)
    nm.createNotificationChannel(ch)
    old.forEach { nm.deleteNotificationChannel(it.id) }
    return id
  }
}
