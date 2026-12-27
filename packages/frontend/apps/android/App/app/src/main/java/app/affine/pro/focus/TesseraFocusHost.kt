package app.affine.pro.focus

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.view.KeyEvent
import android.webkit.WebView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.getcapacitor.CapConfig
import org.json.JSONObject
import java.util.UUID

/**
 * Tessera Todos focus timer on Android, ported from the old Tauri app (tessera-atlas MainActivity).
 *
 * The timer itself lives in [TesseraFocusService] (foreground service + AlarmManager), so a running
 * focus or break keeps going, and its alarm rings, while the app is in the background or killed.
 * This class is the activity side: it exposes `window.TesseraAndroid` (see [TesseraFocusBridge]),
 * forwards service events to the web app, and runs the lifecycle hooks MainActivity calls.
 * The web side (tessera-module tauriAndroidAdapter.ts) already speaks this bridge.
 */
class TesseraFocusHost(private val activity: AppCompatActivity) {
  private val bridge = TesseraFocusBridge(activity, this)
  private var webView: WebView? = null
  private var receiver: BroadcastReceiver? = null
  private var suppressVolumeKeyUpUntilMs = 0L

  @Volatile
  internal var pendingNotificationTap = false

  /** Call once the Capacitor WebView exists. */
  fun attach(view: WebView) {
    webView = view
    exposeBridge(view)
    registerReceiver()
    handleLaunchIntent(activity.intent)
  }

  /**
   * `window.TesseraAndroid`, for the app's own page only. Android gives a JavaScript interface to every frame, also to
   * web pages embedded in a note. They get only a [TesseraFocusGate], which opens with a secret that WebView hands to
   * the app's origin alone.
   */
  private fun exposeBridge(view: WebView) {
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
      Log.e(TAG, "WebView is too old: no focus alarms and reminders")
      return
    }
    val key = UUID.randomUUID().toString()
    view.addJavascriptInterface(TesseraFocusGate(key, bridge), "TesseraAndroidGate")
    val script = """
      if (window === window.top) {
        let bridge;
        Object.defineProperty(window, 'TesseraAndroid', {
          configurable: true,
          get: () => (bridge ??= window.TesseraAndroidGate?.open('$key') ?? undefined),
        });
      }
    """.trimIndent()
    WebViewCompat.addDocumentStartJavaScript(view, script, setOf(appOrigin()))
  }

  private fun appOrigin(): String {
    val config = CapConfig.loadDefault(activity)
    val server = config.serverUrl?.let(Uri::parse) ?: return "${config.androidScheme}://${config.hostname}"
    return "${server.scheme}://${server.encodedAuthority}"
  }

  fun onCreate() {
    TesseraFocusService.mainActivityAlive = true
  }

  fun onNewIntent(intent: Intent) = handleLaunchIntent(intent)

  fun onPermissionResult(requestCode: Int, grantResults: IntArray) =
    bridge.onPermissionResult(requestCode, grantResults)

  fun onStart() {
    suppressNextBubbleOnStop = false
    if (TesseraFocusService.isTimerActive()) {
      startServiceSafely(serviceIntent(TesseraFocusService.ACTION_HIDE_BUBBLE))
    }
    eval("window.dispatchEvent(new Event('focus'))")
  }

  fun onResume() {
    TesseraFocusService.mainActivityResumed = true
    suppressNextBubbleOnStop = false
    eval("window.__tesseraCheckPendingFocusActions && window.__tesseraCheckPendingFocusActions();")
    checkReminderActions()
    eval("window.dispatchEvent(new Event('focus'))")
  }

  fun onPause() {
    TesseraFocusService.mainActivityResumed = false
    eval("window.__tesseraFlushPendingWrites && window.__tesseraFlushPendingWrites();")
  }

  /** Leaving the app with a timer running shows the floating bubble (when the user allowed it). */
  fun onStop() {
    if (suppressNextBubbleOnStop) {
      suppressNextBubbleOnStop = false
      return
    }
    val canDraw = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(activity)
    val show = FocusServiceLogic.shouldShowBubbleOnStop(
      false,
      TesseraFocusService.hasActiveOrPersistedTimer(activity),
      TesseraFocusService.isFloatingBubbleEnabled(activity),
    )
    if (!canDraw || !show) return
    val intent = serviceIntent(TesseraFocusService.ACTION_SHOW_BUBBLE)
    try {
      activity.startService(intent)
    } catch (err: IllegalStateException) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        intent.putExtra(TesseraFocusService.EXTRA_STARTED_AS_FOREGROUND, true)
        try {
          ContextCompat.startForegroundService(activity, intent)
        } catch (fgErr: Exception) {
          Log.w(TAG, "show bubble failed", fgErr)
        }
      }
    } catch (err: Exception) {
      Log.w(TAG, "show bubble failed", err)
    }
  }

  fun onDestroy() {
    TesseraFocusService.mainActivityResumed = false
    TesseraFocusService.mainActivityAlive = false
    receiver?.let {
      try {
        activity.unregisterReceiver(it)
      } catch (_: Exception) {
      }
    }
    receiver = null
    webView = null
  }

  /** Volume keys silence a ringing focus alarm, like a phone alarm. Returns true when consumed. */
  fun dispatchKeyEvent(event: KeyEvent): Boolean {
    val volumeKey = event.keyCode == KeyEvent.KEYCODE_VOLUME_UP ||
      event.keyCode == KeyEvent.KEYCODE_VOLUME_DOWN ||
      event.keyCode == KeyEvent.KEYCODE_VOLUME_MUTE
    if (!volumeKey) return false
    if (TesseraFocusService.isAlarmRinging()) {
      if (event.action == KeyEvent.ACTION_DOWN) {
        suppressVolumeKeyUpUntilMs = SystemClock.elapsedRealtime() + 800L
        silenceRingingAlarm()
      }
      return true
    }
    return event.action == KeyEvent.ACTION_UP &&
      SystemClock.elapsedRealtime() <= suppressVolumeKeyUpUntilMs
  }

  internal fun serviceIntent(action: String) =
    Intent(activity, TesseraFocusService::class.java).apply { this.action = action }

  internal fun startServiceSafely(intent: Intent) {
    try {
      activity.startService(intent)
    } catch (_: Exception) {
    }
  }

  private fun silenceRingingAlarm() {
    startServiceSafely(serviceIntent(TesseraFocusService.ACTION_DISMISS_ALARM))
    eval("(function(){ if (typeof window.__tesseraSilenceAlarm === 'function') window.__tesseraSilenceAlarm(); })()")
  }

  private fun handleLaunchIntent(intent: Intent?) {
    if (intent == null || !intent.getBooleanExtra(TesseraFocusService.EXTRA_FROM_NOTIFICATION, false)) return
    intent.removeExtra(TesseraFocusService.EXTRA_FROM_NOTIFICATION)
    pendingNotificationTap = true
    silenceRingingAlarm()
    eval("(function(){ if (typeof window.__tesseraOnNotificationTap === 'function') window.__tesseraOnNotificationTap(); })()")
  }

  private fun registerReceiver() {
    if (receiver != null) return
    val r = object : BroadcastReceiver() {
      override fun onReceive(context: Context?, intent: Intent?) {
        when (intent?.action) {
          TesseraFocusService.ACTION_ALARM_DISMISSED -> emit("alarmDismissed", JSONObject())
          TesseraFocusService.ACTION_FOCUS_COMPLETED -> {
            val title = intent.getStringExtra(TesseraFocusService.EXTRA_TITLE) ?: "Deep Focus"
            emit("focusCompleted", JSONObject().put("title", title))
          }
          TaskReminders.ACTION_PRESSED -> checkReminderActions()
          TesseraFocusService.ACTION_NATIVE_FOCUS_ACTION -> {
            val control = intent.getStringExtra(TesseraFocusService.EXTRA_CONTROL_ACTION) ?: return
            sendControl(control)
          }
        }
      }
    }
    val filter = IntentFilter().apply {
      addAction(TesseraFocusService.ACTION_FOCUS_COMPLETED)
      addAction(TesseraFocusService.ACTION_ALARM_DISMISSED)
      addAction(TesseraFocusService.ACTION_NATIVE_FOCUS_ACTION)
      addAction(TaskReminders.ACTION_PRESSED)
    }
    ContextCompat.registerReceiver(activity, r, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
    receiver = r
  }

  /** A button of the focus notification. Pressed before the web app has loaded its todos, it waits for them. */
  internal fun sendControl(control: String) {
    val wv = webView ?: return
    val atMs = System.currentTimeMillis()
    val script = "(function(){ if (!window.__tesseraOnNativeFocusAction) return false; " +
      "setTimeout(function(){ window.__tesseraOnNativeFocusAction(${JSONObject.quote(control)}); }); return true; })()"
    wv.post {
      wv.evaluateJavascript(script) { taken ->
        if (taken == "true") return@evaluateJavascript
        TesseraFocusService.appendPendingNativeControlAction(activity, control, atMs)
        // It may have loaded meanwhile.
        eval("window.__tesseraCheckPendingFocusActions && window.__tesseraCheckPendingFocusActions();")
      }
    }
  }

  private fun checkReminderActions() =
    eval("window.__tesseraCheckReminderActions && window.__tesseraCheckReminderActions();")

  private fun emit(name: String, payload: JSONObject) {
    eval("window.__tesseraOnNativeEvent && window.__tesseraOnNativeEvent(${JSONObject.quote(name)}, $payload);")
  }

  private fun eval(script: String) {
    val wv = webView ?: return
    wv.post { wv.evaluateJavascript(script, null) }
  }

  companion object {
    private const val TAG = "TesseraFocusHost"

    /** Set before opening a system settings page, so leaving the app does not pop the bubble. */
    @Volatile
    @JvmStatic
    var suppressNextBubbleOnStop = false
  }
}
