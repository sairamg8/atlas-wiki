package app.affine.pro

import android.app.Activity
import android.os.SystemClock

/**
 * Android stops the process of the web page when memory is low, and a crash of the page ends it too. If the app does
 * not handle that, Android ends the whole app, with a running focus. This opens the page again instead.
 */
internal class PageRecovery(private val activity: Activity) {
  private var visible = false
  private var gone = false

  /** False lets Android end the app: a page that stops again and again would never open. */
  fun onPageGone(): Boolean {
    val now = SystemClock.elapsedRealtime()
    if (visible && now < noRetryUntil) return false
    noRetryUntil = now + RETRY_MS
    gone = true
    // In the background it waits: memory is low, and nobody sees the page.
    if (visible) activity.recreate()
    return true
  }

  fun onStart() {
    visible = true
    if (gone) activity.recreate()
  }

  fun onStop() {
    visible = false
  }

  companion object {
    private const val RETRY_MS = 60_000L

    // Lives longer than the activity, which is new after every try.
    var noRetryUntil = 0L
  }
}
