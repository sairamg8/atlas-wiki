package app.affine.pro

import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.getcapacitor.BridgeActivity

/**
 * Tells the web app when the network becomes usable again.
 *
 * Android's WebView never fires the HTML `online` event, so after airplane
 * mode or a dead Wi-Fi the Drive sync only noticed the network on its next
 * backoff timer (up to a minute). This reports a validated default network
 * as the window event `atlasnetworkonline`; store-client.ts forwards it to the
 * sync worker, which polls and pushes at once.
 */
class NetworkWatcher(private val activity: BridgeActivity) {
    private var callback: ConnectivityManager.NetworkCallback? = null
    private var usable = false

    fun start() {
        if (callback != null) return
        val manager = activity.getSystemService(ConnectivityManager::class.java) ?: return
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
                val now = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                    caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
                if (now && !usable) notifyOnline()
                usable = now
            }

            override fun onLost(network: Network) {
                usable = false
            }
        }
        try {
            // Callbacks arrive on the main thread, where the bridge must be used.
            manager.registerDefaultNetworkCallback(cb, Handler(Looper.getMainLooper()))
            callback = cb
        } catch (e: RuntimeException) {
            Log.w(TAG, "network callback unavailable", e)
        }
    }

    fun stop() {
        val cb = callback ?: return
        callback = null
        try {
            activity.getSystemService(ConnectivityManager::class.java)?.unregisterNetworkCallback(cb)
        } catch (e: RuntimeException) {
            Log.w(TAG, "network callback already gone", e)
        }
    }

    private fun notifyOnline() {
        activity.bridge?.triggerWindowJSEvent("atlasnetworkonline")
    }

    private companion object {
        const val TAG = "NetworkWatcher"
    }
}
