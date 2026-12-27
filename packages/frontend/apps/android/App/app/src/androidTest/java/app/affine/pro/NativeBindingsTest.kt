package app.affine.pro

import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Test
import org.junit.runner.RunWith
import uniffi.affine_mobile_native.newDocStoragePool

@RunWith(AndroidJUnit4::class)
class NativeBindingsTest {
    @Test
    fun nativeLibraryCreatesAndClosesAStoragePool() {
        newDocStoragePool().close()
    }
}
