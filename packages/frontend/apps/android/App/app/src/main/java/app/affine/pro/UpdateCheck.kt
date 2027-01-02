package app.affine.pro

import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.util.Log
import android.widget.Toast
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.withResumed
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

private const val repo = "sairamg8/atlas-wiki"

internal fun newerRelease(currentCode: Int, tag: String): String? {
    if (!Regex("""v[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}""").matches(tag)) return null
    val version = tag.drop(1)
    val code = version.split('.').fold(0) { n, part -> n * 1000 + part.toInt() }
    return version.takeIf { code > currentCode }
}

private fun latestVersion(): String? {
    val url = URL("https://api.github.com/repos/$repo/releases/latest")
    val connection = url.openConnection() as HttpURLConnection
    try {
        connection.connectTimeout = 4000
        connection.readTimeout = 4000
        connection.setRequestProperty("User-Agent", "Atlas-Wiki")
        val release = JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
        if (release.optBoolean("draft") || release.optBoolean("prerelease")) return null
        return newerRelease(BuildConfig.VERSION_CODE, release.getString("tag_name"))
    } finally {
        connection.disconnect()
    }
}

fun MainActivity.checkForUpdate() {
    lifecycleScope.launch {
        val version = try {
            withContext(Dispatchers.IO) { latestVersion() }
        } catch (error: Exception) {
            Log.w("AtlasWiki", "Update check failed", error)
            return@launch
        } ?: return@launch
        lifecycle.withResumed {
            if (isFinishing || isDestroyed) return@withResumed
            AlertDialog.Builder(this@checkForUpdate)
                .setTitle("Update Atlas Wiki to $version?")
                .setMessage("You have ${BuildConfig.VERSION_NAME}. Open the downloaded APK to install the update.")
                .setNegativeButton("Later", null)
                .setPositiveButton("Download update") { _, _ ->
                    val url = "https://github.com/$repo/releases/download/v$version/Atlas-Wiki-$version-android-arm64.apk"
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                    } catch (error: Exception) {
                        Toast.makeText(this@checkForUpdate, error.toString(), Toast.LENGTH_LONG).show()
                    }
                }
                .show()
        }
    }
}
