package app.affine.pro.focus

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Shows a todo reminder when its alarm fires, takes the Done and Snooze buttons of its notification, and re-arms all
 * reminders after a reboot or update.
 */
class TaskReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    when (val action = intent?.action) {
      TaskReminders.ACTION_FIRE -> TaskReminders.fire(
        context,
        intent.getStringExtra(TaskReminders.EXTRA_ID) ?: return,
      )
      TaskReminders.ACTION_DONE,
      TaskReminders.ACTION_SNOOZE,
      -> TaskReminders.press(
        context,
        intent.getStringExtra(TaskReminders.EXTRA_REMINDER) ?: return,
        snooze = action == TaskReminders.ACTION_SNOOZE,
      )
      TaskReminders.ACTION_RANG_OUT -> TaskReminders.rangOut(context, intent)
      Intent.ACTION_BOOT_COMPLETED,
      Intent.ACTION_MY_PACKAGE_REPLACED,
      -> {
        TaskReminders.restore(context)
        FocusAlarmScheduler.restoreBreakAlarm(context)
        TesseraFocusService.restoreTimer(context)
      }
      Intent.ACTION_TIMEZONE_CHANGED,
      Intent.ACTION_TIME_CHANGED,
      "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED",
      -> TaskReminders.restore(context)
    }
  }
}
