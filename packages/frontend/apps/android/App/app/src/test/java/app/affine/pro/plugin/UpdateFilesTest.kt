package app.affine.pro.plugin

import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class UpdateFilesTest {
    @get:Rule
    val dir = TemporaryFolder()

    @Test
    fun onlyTheCurrentUpdateIsKept() {
        val current = dir.newFile("atlas-1.0.3.apk")
        dir.newFile("atlas-1.0.2.apk")
        dir.newFile("update123.part")
        keepOnlyUpdate(current, dir.root)
        assertEquals(listOf(current), dir.root.listFiles()!!.toList())
        keepOnlyUpdate(null, dir.root)
        assertEquals(0, dir.root.listFiles()!!.size)
    }
}
