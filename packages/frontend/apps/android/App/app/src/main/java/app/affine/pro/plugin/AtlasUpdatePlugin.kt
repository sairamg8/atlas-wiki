package app.affine.pro.plugin

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Base64
import androidx.core.content.FileProvider
import app.affine.pro.BuildConfig
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.OutputStream
import java.net.URL
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.Signature
import java.security.spec.X509EncodedKeySpec
import java.util.concurrent.Executors
import javax.net.ssl.HttpsURLConnection
import org.json.JSONObject

/** Deletes installed updates, and downloads that were cut off when Android stopped the app. */
internal fun keepOnlyUpdate(current: File?, dir: File) {
    dir.listFiles()?.forEach { if (it != current) it.delete() }
}

@CapacitorPlugin(name = "AtlasUpdate")
class AtlasUpdatePlugin : Plugin() {
    private val worker = Executors.newSingleThreadExecutor()
    private var ready: Pair<File, String>? = null

    override fun handleOnDestroy() {
        worker.shutdownNow()
        super.handleOnDestroy()
    }

    /** Opens [url], following only the redirects UpdateRedirects allows. */
    private fun open(url: URL): HttpsURLConnection {
        var current = url
        var hop = 0
        while (true) {
            UpdateRedirects.requireHttps(current)
            val http = current.openConnection() as HttpsURLConnection
            http.connectTimeout = 15000
            http.readTimeout = 45000
            http.instanceFollowRedirects = false
            val code = http.responseCode
            if (code !in 300..399) return http
            val location = http.getHeaderField("Location")
            http.disconnect()
            current = UpdateRedirects.next(current, location, hop++)
        }
    }

    private fun fetch(url: URL, output: OutputStream, limit: Long, missing: String) {
        val http = open(url)
        try {
            require(http.responseCode != 404) { missing }
            require(http.responseCode == 200) { "Release server returned ${http.responseCode}" }
            http.inputStream.use { input ->
                val buffer = ByteArray(65536)
                var total = 0L
                while (true) {
                    if (Thread.currentThread().isInterrupted) {
                        throw InterruptedException("Update download cancelled")
                    }
                    val count = input.read(buffer)
                    if (count < 0) break
                    total += count
                    require(total <= limit) { "Update exceeds expected size" }
                    output.write(buffer, 0, count)
                }
            }
        } finally {
            http.disconnect()
        }
    }

    private fun digest(file: File): String {
        val hash = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buffer = ByteArray(65536)
            while (true) {
                val count = input.read(buffer)
                if (count < 0) break
                hash.update(buffer, 0, count)
            }
        }
        return hash.digest().joinToString("") { "%02x".format(it) }
    }

    private fun checkRelease(url: URL, download: Boolean): JSObject {
        val bytes = ByteArrayOutputStream()
        fetch(url, bytes, 65536, "No release is published yet")
        val envelope = JSONObject(bytes.toString("UTF-8"))
        val payload = envelope.getString("payload")
        val key = X509EncodedKeySpec(Base64.decode(BuildConfig.ATLAS_UPDATE_KEY, Base64.DEFAULT))
        val verifier = Signature.getInstance("SHA256withECDSA")
        verifier.initVerify(KeyFactory.getInstance("EC").generatePublic(key))
        verifier.update(payload.toByteArray(Charsets.UTF_8))
        require(verifier.verify(Base64.decode(envelope.getString("signature"), Base64.DEFAULT))) {
            "Release signature verification failed"
        }
        val release = JSONObject(payload)
        require(release.getString("product") == context.packageName) { "Wrong application" }
        val version = release.getString("version")
        require(Regex("""\d{1,2}\.\d{1,3}\.\d{1,3}""").matches(version))
        val code = version.split('.').fold(0) { n, s -> n * 1000 + s.toInt() }
        val dir = File(context.cacheDir, "atlas-updates")
        if (code <= BuildConfig.VERSION_CODE) {
            keepOnlyUpdate(null, dir)
            return JSObject()
        }
        val apk = release.getJSONObject("artifacts").getJSONObject("apk")
        val name = apk.getString("name")
        val size = apk.getLong("bytes")
        val expected = apk.getString("sha256")
        require(Regex("""[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.apk""").matches(name) && size in 1L..1073741824L)
        dir.mkdirs()
        val file = File(dir, name)
        keepOnlyUpdate(file, dir)
        var cached = file.isFile && file.length() == size && digest(file) == expected
        if (!cached && download) {
            val temp = File.createTempFile("update", ".part", dir)
            try {
                // The feed was there: a newer release took its place meanwhile.
                temp.outputStream().use { fetch(URL(url, name), it, size, "The release changed during the download") }
                require(temp.length() == size && digest(temp) == expected) { "Update checksum failed" }
                check(temp.renameTo(file)) { "Unable to save update" }
                cached = true
            } finally {
                temp.delete()
            }
        }
        if (cached) {
            val info = context.packageManager.getPackageArchiveInfo(file.absolutePath, 0)
            @Suppress("DEPRECATION")
            require(info?.packageName == context.packageName && info.versionCode == code) { "Unexpected APK" }
            ready = file to expected
        }
        return JSObject().put("update", JSObject().put("version", version).put("bytes", size).put("ready", cached))
    }

    private fun runOnWorker(call: PluginCall, block: () -> Unit) {
        if (worker.isShutdown) {
            call.reject("Activity closed")
            return
        }
        try {
            worker.execute(block)
        } catch (_: java.util.concurrent.RejectedExecutionException) {
            call.reject("Activity closed")
        }
    }

    @PluginMethod
    fun check(call: PluginCall) {
        runOnWorker(call) {
            try {
                call.resolve(checkRelease(URL(call.getString("feed")), call.getBoolean("download") == true))
            } catch (e: Exception) {
                call.reject(e.message ?: "Update check failed", e)
            }
        }
    }

    private fun mayInstall() =
        Build.VERSION.SDK_INT < 26 || context.packageManager.canRequestPackageInstalls()

    /** Only looks; [install] is what opens the system permission page. */
    @PluginMethod
    fun canInstall(call: PluginCall) {
        call.resolve(JSObject().put("allowed", mayInstall()))
    }

    @PluginMethod
    fun install(call: PluginCall) {
        runOnWorker(call) {
            try {
                val (file, expected) = requireNotNull(ready) { "Download an update first" }
                require(digest(file) == expected) { "Update checksum failed" }
                val host = activity ?: error("Activity unavailable")
                if (Build.VERSION.SDK_INT >= 26 && !mayInstall()) {
                    host.runOnUiThread {
                        if (!host.isFinishing && !host.isDestroyed) {
                            host.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:${context.packageName}")))
                        }
                    }
                    call.reject("Allow installs from Atlas Wiki. The update continues when you come back to the app.")
                    return@runOnWorker
                }
                val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                host.runOnUiThread {
                    if (host.isFinishing || host.isDestroyed) {
                        call.reject("Activity closed")
                        return@runOnUiThread
                    }
                    try {
                        host.startActivity(Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(uri, "application/vnd.android.package-archive")
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        })
                        call.resolve()
                    } catch (e: Exception) {
                        call.reject(e.message ?: "Could not open installer", e)
                    }
                }
            } catch (e: Exception) {
                call.reject(e.message ?: "Could not open installer", e)
            }
        }
    }
}
