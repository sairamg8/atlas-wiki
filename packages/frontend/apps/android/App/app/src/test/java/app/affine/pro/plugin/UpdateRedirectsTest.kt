package app.affine.pro.plugin

import java.net.URL
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class UpdateRedirectsTest {
    private val feed = URL("https://github.com/o/r/releases/latest/download/latest.json")

    @Test
    fun followsGitHubReleaseRedirects() {
        val tag = UpdateRedirects.next(feed, "/o/r/releases/download/v1.0.2/latest.json", 0)
        assertEquals("https://github.com/o/r/releases/download/v1.0.2/latest.json", tag.toString())
        val cdn = UpdateRedirects.next(tag, "https://release-assets.githubusercontent.com/x?sig=1", 1)
        assertEquals("release-assets.githubusercontent.com", cdn.host)
    }

    @Test
    fun refusesOtherHostsHttpMissingTargetsAndLoops() {
        assertThrows(IllegalArgumentException::class.java) {
            UpdateRedirects.next(feed, "https://evil.example/latest.json", 0)
        }
        assertThrows(IllegalArgumentException::class.java) {
            UpdateRedirects.next(feed, "http://github.com/latest.json", 0)
        }
        assertThrows(IllegalArgumentException::class.java) { UpdateRedirects.next(feed, null, 0) }
        assertThrows(IllegalArgumentException::class.java) {
            UpdateRedirects.next(feed, "/again", UpdateRedirects.MAX)
        }
        assertThrows(IllegalArgumentException::class.java) {
            UpdateRedirects.requireHttps(URL("http://example.com/latest.json"))
        }
    }
}
