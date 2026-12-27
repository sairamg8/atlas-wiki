package app.affine.pro.focus

import android.content.SharedPreferences
import org.json.JSONObject

/** The number of each reminder, for its alarm and its notification. */
internal object TaskReminderCodes {
  private const val KEY_CODES = "requestCodes"
  private const val KEY_NEXT_CODE = "nextRequestCode"

  // Persisted monotonic IDs per reminder prevent hashCode collisions; offset clear of focus codes (41xx).
  fun codeOf(prefs: SharedPreferences, id: String, active: () -> Set<String>): Int {
    val codes = try {
      JSONObject(prefs.getString(KEY_CODES, "{}") ?: "{}")
    } catch (_: Exception) {
      JSONObject()
    }
    if (codes.has(id)) return codes.getInt(id)
    val next = prefs.getInt(KEY_NEXT_CODE, 1).coerceAtLeast(1)
    val code = 0x5000_0000 or (next and 0x0FFF_FFFF)
    codes.put(id, code)
    // Cap stored mappings so removed reminders never grow SharedPreferences unbounded. The newest stay too: their
    // notifications can still be there, and Done has to find them.
    if (codes.length() > TaskReminder.MAX * 2) {
      val kept = active()
      codes.keys().asSequence().toList()
        .filter { it !in kept && codes.getInt(it) <= code - TaskReminder.MAX }
        .forEach { codes.remove(it) }
    }
    prefs.edit()
      .putString(KEY_CODES, codes.toString())
      .putInt(KEY_NEXT_CODE, next + 1)
      .apply()
    return code
  }
}
