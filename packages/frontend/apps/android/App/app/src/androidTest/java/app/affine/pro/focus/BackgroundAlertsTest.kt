package app.affine.pro.focus

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import android.os.SystemClock
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import app.affine.pro.MainActivity
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class BackgroundAlertsTest {
    private val context: Context get() = InstrumentationRegistry.getInstrumentation().targetContext
    private val manager get() = context.getSystemService(NotificationManager::class.java)

    @Before
    fun allowNotifications() {
        if (Build.VERSION.SDK_INT >= 33) {
            InstrumentationRegistry.getInstrumentation().uiAutomation
                .grantRuntimePermission(context.packageName, Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    @After
    fun clearReminders() {
        saveList()
        TaskReminders.sync(context, "[]")
        manager.activeNotifications.filter { title(it.notification)?.startsWith("Test ") == true }.forEach { manager.cancel(it.id) }
    }

    private fun title(n: Notification) = n.extras.getString(Notification.EXTRA_TITLE)
    private fun shown(title: String) = manager.activeNotifications.any { title(it.notification) == title }

    /** Each reminder is due [Pair.second] seconds from now. */
    private fun list(vararg reminders: Pair<String, Long>): String {
        val list = JSONArray()
        reminders.forEach { (title, seconds) ->
            list.put(JSONObject().put("id", title).put("title", title).put("body", "Due now")
                .put("atMs", System.currentTimeMillis() + seconds * 1000))
        }
        return list.toString()
    }

    /** The list as an earlier run of the app left it. */
    private fun saveList(vararg reminders: Pair<String, Long>) {
        context.getSharedPreferences("tessera_task_reminders", Context.MODE_PRIVATE)
            .edit().putString("list", list(*reminders)).commit()
    }

    @Test
    fun aReminderRingsOnTimeWithTheAppClosed() {
        assertEquals(1, TaskReminders.sync(context, list("Test deadline" to 5L)))
        SystemClock.sleep(4000)
        assertFalse("not early", shown("Test deadline"))
        awaitCondition("On time", 4000) { shown("Test deadline") }
    }

    @Test
    fun remindersMayRingOnTimeWithoutAsking() {
        assumeTrue("exact alarms need no permission before Android 12", Build.VERSION.SDK_INT >= 31)
        assertTrue(context.getSystemService(AlarmManager::class.java).canScheduleExactAlarms())
    }

    @Test
    fun restartShowsWhatWasMissedWhileThePhoneWasOff() {
        saveList("Test missed" to -5400L, "Test last week" to -7L * 24 * 3600, "Test later" to 3600L)
        assertEquals("only the later one is armed", 1, TaskReminders.restore(context))
        awaitCondition("Missed reminder", 5000) { shown("Test missed") }
        assertFalse("too old", shown("Test last week"))
        assertFalse("not due yet", shown("Test later"))

        manager.activeNotifications.filter { title(it.notification) == "Test missed" }.forEach { manager.cancel(it.id) }
        awaitCondition("Dismissed", 5000) { !shown("Test missed") }
        TaskReminders.restore(context)
        SystemClock.sleep(1000)
        assertFalse("shown only once", shown("Test missed"))
    }

    @Test
    fun openingTheAppShowsALateReminderInsteadOfCancellingIt() {
        saveList("Test late" to -300L, "Test removed" to 3600L)
        // The web app leaves past reminders out, and "removed" was completed or deleted.
        assertEquals(0, TaskReminders.sync(context, "[]"))
        awaitCondition("Late reminder", 5000) { shown("Test late") }
        assertFalse(shown("Test removed"))
    }

    private fun awaitCondition(label: String, timeout: Long, ready: () -> Boolean) {
        val end = SystemClock.elapsedRealtime() + timeout
        while (!ready() && SystemClock.elapsedRealtime() < end) SystemClock.sleep(200)
        assertTrue(label, ready())
    }

    @Test
    fun firstLoadHandsOffFocusAndReminderBeforeBackground() {
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            fun evaluate(script: String): String? {
                val replies = ArrayBlockingQueue<String>(1)
                scenario.onActivity { activity ->
                    activity.bridge.webView.evaluateJavascript(script) { replies.offer(it ?: "null") }
                }
                return replies.poll(10, TimeUnit.SECONDS)
            }
            try {
                awaitCondition("Native bridge available on first load", 30000) {
                    evaluate("typeof window.TesseraAndroid?.updateFocusNotification === 'function'") == "true"
                }
                assertEquals("true", evaluate("""TesseraAndroid.updateFocusNotification(true,"Test focus",Date.now()+8000,8,5,0,"chime",false,false,0)"""))
                // Only the handover: once its storage has loaded, the page replaces this list with its own.
                assertEquals("1", evaluate("""TesseraAndroid.syncTaskReminders(JSON.stringify([{id:"test",atMs:Date.now()+9000,title:"Test deadline",body:"Due now"}]))"""))
                awaitCondition("Ongoing timer", 6000) { manager.activeNotifications.any { it.id == 4101 } }
                scenario.moveToState(Lifecycle.State.CREATED)
                awaitCondition("Background focus completion", 15000) { manager.activeNotifications.any { it.id == 4102 } }
            } finally {
                scenario.moveToState(Lifecycle.State.RESUMED)
                evaluate("TesseraAndroid.clearFocusNotification()")
            }
        }
    }
}
