package app.affine.pro.plugin

import android.app.Application
import android.content.ContentProvider
import android.content.ContentValues
import android.net.Uri
import android.os.ParcelFileDescriptor
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class, sdk = [34])
class FileSaverWriteTest {

    @get:Rule
    val temporaryFolder = TemporaryFolder()

    /** Opens the file as the phone's file app does. */
    class Documents : ContentProvider() {
        override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor =
            ParcelFileDescriptor.open(File(uri.path!!), ParcelFileDescriptor.parseMode(mode))

        override fun onCreate() = true
        override fun getType(uri: Uri) = null
        override fun insert(uri: Uri, values: ContentValues?) = null
        override fun delete(uri: Uri, where: String?, args: Array<String>?) = 0
        override fun update(uri: Uri, values: ContentValues?, where: String?, args: Array<String>?) = 0
        override fun query(uri: Uri, columns: Array<String>?, where: String?, args: Array<String>?, order: String?) = null
    }

    @Test
    fun aShorterFileReplacesALongerOne() {
        Robolectric.buildContentProvider(Documents::class.java).create("documents")
        val old = temporaryFolder.newFile("backup.affine").apply { writeText("a longer backup") }
        val file = temporaryFolder.newFile("staged").apply { writeText("short") }

        StagedFile("1", file, "backup.affine", "application/octet-stream").writeTo(
            RuntimeEnvironment.getApplication().contentResolver,
            Uri.parse("content://documents${old.path}"),
        )

        assertEquals("short", old.readText())
    }
}
