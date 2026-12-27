package app.affine.pro.focus

import android.Manifest
import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.util.Log
import android.webkit.JavascriptInterface
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject

/**
 * `window.TesseraAndroid`: the JavaScript surface the web app uses to hand the Todos focus/break
 * timer to [TesseraFocusService] (foreground service + AlarmManager) so it survives the app being
 * backgrounded or killed. Method names/signatures match `TesseraAndroidBridge` in atlas-shared.
 */
class TesseraFocusBridge(
  private val activity: AppCompatActivity,
  private val host: TesseraFocusHost,
) {
  private val ctx: Context get() = activity.applicationContext

  @JavascriptInterface
  fun updateFocusNotification(
    running: Boolean,
    taskTitle: String?,
    endsAtEpochMs: Long,
    remainingSec: Int,
    alarmDurationSec: Int,
    alarmVolume: Int,
    alarmPreset: String?,
    overtimeNudge15m: Boolean,
    isOvertime: Boolean,
    overtimeSec: Int,
  ): Boolean {
    val intent = host.serviceIntent(TesseraFocusService.ACTION_UPDATE).apply {
      putExtra(TesseraFocusService.EXTRA_RUNNING, running)
      putExtra(TesseraFocusService.EXTRA_TITLE, taskTitle)
      putExtra(TesseraFocusService.EXTRA_ENDS_AT, endsAtEpochMs)
      putExtra(TesseraFocusService.EXTRA_REMAINING_SEC, remainingSec)
      putExtra(TesseraFocusService.EXTRA_OVERTIME_SEC, overtimeSec)
      putExtra(TesseraFocusService.EXTRA_ALARM_DURATION_SEC, alarmDurationSec)
      putExtra(TesseraFocusService.EXTRA_ALARM_VOLUME, alarmVolume)
      putExtra(TesseraFocusService.EXTRA_ALARM_PRESET, alarmPreset)
      putExtra(TesseraFocusService.EXTRA_OVERTIME_NUDGE, overtimeNudge15m)
      putExtra(TesseraFocusService.EXTRA_IS_OVERTIME, isOvertime)
      putExtra(TesseraFocusService.EXTRA_STARTED_AS_FOREGROUND, true)
    }
    return startForeground(intent)
  }

  @JavascriptInterface
  fun clearFocusNotification() {
    host.startServiceSafely(host.serviceIntent(TesseraFocusService.ACTION_STOP))
  }

  @JavascriptInterface
  fun dismissFocusAlarm() {
    host.startServiceSafely(host.serviceIntent(TesseraFocusService.ACTION_DISMISS_ALARM))
  }

  @JavascriptInterface
  fun previewFocusAlarm(volume: Int, preset: String?, singleShot: Boolean): Boolean {
    val intent = host.serviceIntent(TesseraFocusService.ACTION_PREVIEW_ALARM).apply {
      putExtra(TesseraFocusService.EXTRA_ALARM_VOLUME, volume)
      putExtra(TesseraFocusService.EXTRA_ALARM_PRESET, preset)
      putExtra(TesseraFocusService.EXTRA_SINGLE_SHOT, singleShot)
      putExtra(TesseraFocusService.EXTRA_STARTED_AS_FOREGROUND, true)
    }
    return startForeground(intent)
  }

  @JavascriptInterface
  fun stopPreviewAlarm() {
    host.startServiceSafely(host.serviceIntent(TesseraFocusService.ACTION_STOP_PREVIEW_ALARM))
  }

  @JavascriptInterface
  fun saveCustomAlarmAudio(dataUrl: String?): Boolean =
    try {
      FocusAlarmAudio.saveCustomAudioDataUrl(ctx, dataUrl)
    } catch (e: Exception) {
      Log.w(TAG, "saveCustomAlarmAudio failed", e)
      false
    }

  @JavascriptInterface
  fun isFocusAlarmRingingJson(): String {
    val ringing = TesseraFocusService.isCompletionAlarmRinging()
    return JSONObject()
      .put("ringing", ringing)
      .put("remainingSec", if (ringing) TesseraFocusService.getCompletionAlarmRemainingSec() else 0)
      .toString()
  }

  @JavascriptInterface
  fun scheduleBreakAlarm(endsAtEpochMs: Long, label: String?, alarmVolume: Int, alarmPreset: String?) {
    val intent = host.serviceIntent(TesseraFocusService.ACTION_SCHEDULE_BREAK).apply {
      putExtra(TesseraFocusService.EXTRA_ENDS_AT, endsAtEpochMs)
      putExtra(TesseraFocusService.EXTRA_TITLE, label)
      putExtra(TesseraFocusService.EXTRA_ALARM_VOLUME, alarmVolume)
      putExtra(TesseraFocusService.EXTRA_ALARM_PRESET, alarmPreset)
      putExtra(TesseraFocusService.EXTRA_STARTED_AS_FOREGROUND, true)
    }
    startForeground(intent)
  }

  @JavascriptInterface
  fun cancelBreakAlarm() {
    host.startServiceSafely(host.serviceIntent(TesseraFocusService.ACTION_CANCEL_BREAK))
  }

  @JavascriptInterface
  fun updateAlarmVolume(volume: Int) {
    host.startServiceSafely(
      host.serviceIntent(TesseraFocusService.ACTION_UPDATE_ALARM_VOLUME)
        .putExtra(TesseraFocusService.EXTRA_ALARM_VOLUME, volume),
    )
  }

  /** Todo reminders: replace the armed list with [json] (see [TaskReminders]). Returns how many are armed. */
  @JavascriptInterface
  fun syncTaskReminders(json: String?): Int =
    try {
      TaskReminders.sync(ctx, json)
    } catch (e: Exception) {
      Log.w(TAG, "syncTaskReminders failed", e)
      -1
    }

  /** Done and Snooze pressed on reminder notifications; empties the queue (see [TaskReminders]). */
  @JavascriptInterface
  fun consumeReminderActionsJson(): String = TaskReminders.takeActions(ctx)

  // ---- Permissions -------------------------------------------------------------------------

  /** Also false when only the todo reminders are turned off in Android's settings. */
  @JavascriptInterface
  fun hasNotificationPermission(): Boolean =
    NotificationManagerCompat.from(ctx).areNotificationsEnabled() && TaskReminderNotification.channelAllowed(ctx)

  /** Only the system dialog (Android 13+). Unlike [requestNotificationPermission] it never opens settings. */
  @JavascriptInterface
  fun askNotificationPermission() {
    if (Build.VERSION.SDK_INT < 33) return
    activity.runOnUiThread {
      activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIFICATIONS)
    }
  }

  @JavascriptInterface
  fun requestNotificationPermission() {
    activity.runOnUiThread {
      val granted = Build.VERSION.SDK_INT < 33 ||
        ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) ==
        PackageManager.PERMISSION_GRANTED
      if (granted) {
        openNotificationSettings()
      } else {
        activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_ALLOW_ALERTS)
      }
    }
  }

  /** Android shows its dialog only until it was refused twice. From then on it answers "denied" by itself. */
  fun onPermissionResult(requestCode: Int, grantResults: IntArray) {
    if (requestCode != REQ_ALLOW_ALERTS || Build.VERSION.SDK_INT < 33) return
    if (grantResults.firstOrNull() != PackageManager.PERMISSION_DENIED) return
    if (!activity.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) {
      openNotificationSettings()
    }
  }

  private fun openNotificationSettings() = openSettings(
    Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName),
  )

  @JavascriptInterface
  fun openAppDetailsSettings() = openSettings(
    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}")),
  )

  @JavascriptInterface
  fun hasExactAlarmPermission(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    return am.canScheduleExactAlarms()
  }

  @JavascriptInterface
  fun requestExactAlarmPermission() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
    openSettings(
      Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${ctx.packageName}")),
    )
  }

  @JavascriptInterface
  fun isIgnoringBatteryOptimizations(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true
    val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
    return pm.isIgnoringBatteryOptimizations(ctx.packageName)
  }

  @JavascriptInterface
  fun requestIgnoreBatteryOptimizations() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return
    openSettings(
      Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${ctx.packageName}")),
    )
  }

  @JavascriptInterface
  fun hasOverlayPermission(): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx)

  @JavascriptInterface
  fun requestOverlayPermission() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return
    openSettings(
      Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${ctx.packageName}")),
    )
  }

  @JavascriptInterface
  fun isFloatingBubbleEnabled(): Boolean = TesseraFocusService.isFloatingBubbleEnabled(ctx)

  @JavascriptInterface
  fun setFloatingBubbleEnabled(enabled: Boolean) {
    TesseraFocusService.setFloatingBubbleEnabled(ctx, enabled)
  }

  @JavascriptInterface
  fun consumePendingFocusActionsJson(): String {
    val prefs = ctx.getSharedPreferences(TesseraFocusService.TIMER_STATE_PREFS, Context.MODE_PRIVATE)
    val raw = prefs.getString("pending_native_control_actions", null)
    prefs.edit()
      .remove("pending_native_control_actions")
      .remove("pending_native_control_action")
      .apply()
    return raw ?: "[]"
  }

  @JavascriptInterface
  fun consumePendingNotificationTap(): Boolean {
    val had = host.pendingNotificationTap
    host.pendingNotificationTap = false
    return had
  }

  // ---- helpers -----------------------------------------------------------------------------

  /** Start the service as foreground when allowed; fall back to a plain start. */
  private fun startForeground(intent: Intent): Boolean =
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        ContextCompat.startForegroundService(ctx, intent)
      } else {
        ctx.startService(intent)
      }
      true
    } catch (e: Exception) {
      Log.w(TAG, "start focus service failed", e)
      false
    }

  private fun openSettings(intent: Intent) {
    activity.runOnUiThread {
      try {
        TesseraFocusHost.suppressNextBubbleOnStop = true
        activity.startActivity(intent)
      } catch (e: Exception) {
        TesseraFocusHost.suppressNextBubbleOnStop = false
        Log.w(TAG, "open settings failed", e)
      }
    }
  }

  private companion object {
    const val TAG = "TesseraFocusBridge"
    const val REQ_NOTIFICATIONS = 4201
    const val REQ_ALLOW_ALERTS = 4202
  }
}
