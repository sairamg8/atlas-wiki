package app.affine.pro.focus

import android.Manifest
import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Settings
import android.webkit.WebView
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowLooper

@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class, sdk = [34])
class FocusBridgeTest {
  private val activity = Robolectric.buildActivity(AppCompatActivity::class.java).get()
  private val host = TesseraFocusHost(activity)
  private val bridge = TesseraFocusBridge(activity, host)
  private val permission = Manifest.permission.POST_NOTIFICATIONS
  private val manager = activity.getSystemService(NotificationManager::class.java)

  private fun opened(): Intent? {
    ShadowLooper.idleMainLooper()
    return shadowOf(activity).nextStartedActivity
  }

  @Test
  fun allowAlertsOpensTheSettingsOnceAndroidNoLongerAsks() {
    bridge.requestNotificationPermission()
    opened() // Android's own dialog
    // Refused for the first time: Android will ask again, so stay in the app.
    val asked = shadowOf(activity).lastRequestedPermission
    assertEquals(permission, asked.requestedPermissions.single())
    shadowOf(activity.packageManager).setShouldShowRequestPermissionRationale(permission, true)
    bridge.onPermissionResult(asked.requestCode, intArrayOf(PackageManager.PERMISSION_DENIED))
    assertNull(opened())

    shadowOf(activity.packageManager).setShouldShowRequestPermissionRationale(permission, false)
    bridge.onPermissionResult(asked.requestCode, intArrayOf(PackageManager.PERMISSION_DENIED))
    val settings = opened()!!
    assertEquals(Settings.ACTION_APP_NOTIFICATION_SETTINGS, settings.action)
    assertEquals(activity.packageName, settings.getStringExtra(Settings.EXTRA_APP_PACKAGE))
  }

  @Test
  fun turnedOffTodoRemindersCountAsNotAllowed() {
    shadowOf(activity.application).grantPermissions(permission)
    assertTrue(bridge.hasNotificationPermission())
    manager.createNotificationChannel(
      NotificationChannel("tessera_todo_reminders", "Todo reminders", NotificationManager.IMPORTANCE_NONE),
    )
    assertFalse(bridge.hasNotificationPermission())
    bridge.requestNotificationPermission()
    assertEquals(Settings.ACTION_APP_NOTIFICATION_SETTINGS, opened()!!.action)
  }

  @Test
  fun theAppInfoButtonOpensAppInfo() {
    bridge.openAppDetailsSettings()
    val settings = opened()!!
    assertEquals(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, settings.action)
    assertEquals("package:${activity.packageName}", settings.dataString)
  }

  @Test
  fun aPressBeforeTheTodosAreLoadedWaitsForThem() {
    // On a screen, a view runs posted work by itself.
    val page = object : WebView(activity) {
      override fun post(action: Runnable) = true.also { action.run() }
    }
    host.attach(page)
    fun press(taken: String): String {
      host.sendControl("complete")
      shadowOf(page).lastEvaluatedJavascriptCallback.onReceiveValue(taken)
      return bridge.consumePendingFocusActionsJson()
    }
    assertEquals("complete", JSONArray(press("false")).getJSONObject(0).getString("action"))
    assertEquals("[]", press("true"))
  }
}
