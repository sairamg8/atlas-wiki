package app.affine.pro

import android.app.Activity
import android.app.Application
import java.time.Duration
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowSystemClock

@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class, sdk = [34])
class PageRecoveryTest {
  class Screen : Activity() {
    var opened = 0
    override fun recreate() {
      opened++
    }
  }

  // The simulated clock starts again for every test.
  @Before
  fun forgetLastTry() {
    PageRecovery.noRetryUntil = 0
  }

  @Test
  fun opensThePageAgainWhenAndroidStopsIt() {
    ShadowSystemClock.advanceBy(Duration.ofHours(1))
    val screen = Robolectric.buildActivity(Screen::class.java).get()
    val recovery = PageRecovery(screen).apply { onStart() }
    assertTrue(recovery.onPageGone())
    assertEquals(1, screen.opened)

    assertFalse("a page that stops again at once would loop", PageRecovery(screen).apply { onStart() }.onPageGone())
    ShadowSystemClock.advanceBy(Duration.ofMinutes(2))
    assertTrue(PageRecovery(screen).apply { onStart() }.onPageGone())
    assertEquals(2, screen.opened)
  }

  @Test
  fun waitsUntilTheAppIsOpenedWhenItIsInTheBackground() {
    ShadowSystemClock.advanceBy(Duration.ofHours(5))
    val screen = Robolectric.buildActivity(Screen::class.java).get()
    val recovery = PageRecovery(screen).apply { onStart() }
    recovery.onStop()
    assertTrue(recovery.onPageGone())
    assertEquals(0, screen.opened)
    recovery.onStart()
    assertEquals(1, screen.opened)
  }
}
