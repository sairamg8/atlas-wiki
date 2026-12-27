package app.affine.pro.focus

import android.webkit.JavascriptInterface

/** All a web page embedded in a note can see of [TesseraFocusBridge]: without the key it stays shut. */
class TesseraFocusGate(private val key: String, private val bridge: TesseraFocusBridge) {
  @JavascriptInterface
  fun open(key: String?): TesseraFocusBridge? = if (key == this.key) bridge else null
}
