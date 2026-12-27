package app.affine.pro.plugin

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.security.KeyStore
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Atlas: the Google refresh token for Drive sync (apps/android/src/gdrive).
 * Encrypted with AES-GCM under an Android Keystore key that never leaves
 * the Keystore; the ciphertext sits in the app's private SharedPreferences.
 */
@CapacitorPlugin(name = "GDriveToken")
class GDriveTokenPlugin : Plugin() {

    private val prefs by lazy {
        context.getSharedPreferences("atlas_gdrive", Context.MODE_PRIVATE)
    }

    @PluginMethod
    fun save(call: PluginCall) {
        val token = call.getString("token")
        if (token.isNullOrEmpty()) {
            call.reject("token is required")
            return
        }
        try {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, key())
            val sealed = cipher.doFinal(token.toByteArray(Charsets.UTF_8))
            prefs.edit()
                .putString(KEY_IV, Base64.encodeToString(cipher.iv, Base64.NO_WRAP))
                .putString(KEY_TOKEN, Base64.encodeToString(sealed, Base64.NO_WRAP))
                .putString(KEY_EMAIL, call.getString("email"))
                .apply()
            call.resolve()
        } catch (e: Exception) {
            call.reject("Could not save the Google token: ${e.message}", e)
        }
    }

    @PluginMethod
    fun load(call: PluginCall) {
        val iv = prefs.getString(KEY_IV, null)
        val sealed = prefs.getString(KEY_TOKEN, null)
        val result = JSObject().put("email", prefs.getString(KEY_EMAIL, null))
        if (iv == null || sealed == null) {
            call.resolve(result.put("token", null))
            return
        }
        try {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(
                Cipher.DECRYPT_MODE,
                key(),
                GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)),
            )
            val token = cipher.doFinal(Base64.decode(sealed, Base64.NO_WRAP))
            call.resolve(result.put("token", String(token, Charsets.UTF_8)))
        } catch (e: javax.crypto.AEADBadTagException) {
            prefs.edit().remove(KEY_IV).remove(KEY_TOKEN).apply()
            call.resolve(result.put("token", null))
        } catch (e: android.security.keystore.KeyPermanentlyInvalidatedException) {
            prefs.edit().remove(KEY_IV).remove(KEY_TOKEN).apply()
            call.resolve(result.put("token", null))
        } catch (e: Exception) {
            call.reject("Could not read the Google token: ${e.message}", e)
        }
    }

    @PluginMethod
    fun clear(call: PluginCall) {
        prefs.edit().clear().apply()
        call.resolve()
    }

    /** Kept out of backups and phone-to-phone transfers; see gdrive/config.ts. */
    @PluginMethod
    fun installId(call: PluginCall) {
        try {
            val id = synchronized(INSTALL_ID_FILE) {
                val file = File(context.noBackupFilesDir, INSTALL_ID_FILE)
                val saved = if (file.exists()) file.readText().trim() else ""
                saved.ifEmpty { UUID.randomUUID().toString().also(file::writeText) }
            }
            call.resolve(JSObject().put("id", id))
        } catch (e: Exception) {
            call.reject("Could not read the install id: ${e.message}", e)
        }
    }

    private fun key(): SecretKey {
        val store = KeyStore.getInstance(KEYSTORE).apply { load(null) }
        (store.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build(),
        )
        return generator.generateKey()
    }

    companion object {
        private const val KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "atlas_gdrive_token_key"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val KEY_IV = "iv"
        private const val KEY_TOKEN = "token"
        private const val KEY_EMAIL = "email"
        private const val INSTALL_ID_FILE = "atlas-install-id"
    }
}
