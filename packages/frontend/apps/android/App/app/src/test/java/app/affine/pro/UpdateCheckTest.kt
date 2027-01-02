package app.affine.pro

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class UpdateCheckTest {
    @Test
    fun comparesStableTagsWithGradleVersionCode() {
        assertEquals("1.1.10", newerRelease(1001009, "v1.1.10"))
        assertEquals("2.0.0", newerRelease(1001009, "v2.0.0"))
        for (tag in listOf("v1.1.8", "v1.1.9", "v2.0.0-beta", "v2.0.0/x")) {
            assertNull(newerRelease(1001009, tag))
        }
    }
}
