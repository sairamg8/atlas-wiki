package app.affine.pro

import android.content.res.ColorStateList
import android.content.ComponentCallbacks2
import android.content.Intent
import android.content.res.Configuration
import android.content.res.Resources
import android.graphics.Color
import android.os.Bundle
import android.view.KeyEvent
import android.view.Gravity
import android.view.View
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebSettings
import android.webkit.WebView
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.coordinatorlayout.widget.CoordinatorLayout
import androidx.core.content.ContextCompat
import androidx.core.graphics.drawable.DrawableCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.updateMargins
import androidx.lifecycle.lifecycleScope
import androidx.vectordrawable.graphics.drawable.VectorDrawableCompat
import app.affine.pro.ai.AIActivity
import app.affine.pro.focus.TesseraFocusHost
import app.affine.pro.plugin.AIButtonPlugin
import app.affine.pro.plugin.AFFiNEThemePlugin
import app.affine.pro.plugin.AuthPlugin
import app.affine.pro.plugin.FileSaverPlugin
import app.affine.pro.plugin.GDriveTokenPlugin
import app.affine.pro.plugin.AtlasUpdatePlugin
import app.affine.pro.plugin.NbStorePlugin
import app.affine.pro.plugin.MobileBackPlugin
import app.affine.pro.plugin.PreviewPlugin
import app.affine.pro.service.GraphQLService
import app.affine.pro.service.SSEService
import app.affine.pro.service.WebService
import app.affine.pro.utils.px2dp
import app.affine.pro.utils.dp2px
import com.getcapacitor.BridgeActivity
import com.getcapacitor.WebViewListener
import com.google.android.material.floatingactionbutton.FloatingActionButton
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.launch
import javax.inject.Inject


@AndroidEntryPoint
class MainActivity : BridgeActivity(), AIButtonPlugin.Callback, AFFiNEThemePlugin.Callback,
    View.OnClickListener {

    @Inject
    lateinit var webService: WebService

    @Inject
    lateinit var sseService: SSEService

    @Inject
    lateinit var graphQLService: GraphQLService

    init {
        registerPlugins(
            listOf(
                AFFiNEThemePlugin::class.java,
                AIButtonPlugin::class.java,
                AuthPlugin::class.java,
                FileSaverPlugin::class.java,
                GDriveTokenPlugin::class.java,
                AtlasUpdatePlugin::class.java,
                NbStorePlugin::class.java,
                MobileBackPlugin::class.java,
                PreviewPlugin::class.java,
            )
        )
    }

    private val fab: FloatingActionButton by lazy {
        FloatingActionButton(this).apply {
            visibility = View.GONE
            layoutParams = CoordinatorLayout.LayoutParams(dp2px(52), dp2px(52)).apply {
                gravity = Gravity.END or Gravity.BOTTOM
                updateMargins(0, 0, dp2px(24), dp2px(86))
            }
            customSize = dp2px(52)
            setImageResource(R.drawable.ic_ai)
            setImageDrawable(
                VectorDrawableCompat.create(resources, R.drawable.ic_ai, theme)?.apply {
                    DrawableCompat.setTint(
                        this,
                        ContextCompat.getColor(context, R.color.affine_primary)
                    )
                })
            setOnClickListener(this@MainActivity)
            val parent = bridge.webView.parent as CoordinatorLayout
            parent.addView(this)
        }
    }

    private val focusHost by lazy { TesseraFocusHost(this) }
    private val networkWatcher by lazy { NetworkWatcher(this) }
    private val pageRecovery = PageRecovery(this)

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        // The library sets the icon colours again after every change of the phone's settings.
        val dark = { res: Resources ->
            pageIsDark ?: (res.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
                == Configuration.UI_MODE_NIGHT_YES)
        }
        enableEdgeToEdge(
            SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT, dark),
            // The library's own colours for the bar with three buttons.
            SystemBarStyle.auto(
                Color.argb(0xe6, 0xff, 0xff, 0xff),
                Color.argb(0x80, 0x1b, 0x1b, 0x1b),
                dark,
            ),
        )
        super.onCreate(savedInstanceState)
        focusHost.onCreate()
        networkWatcher.start()
    }

    override fun load() {
        // Javascript interfaces are visible on the next navigation. Install
        // before Capacitor starts the first page so cold starts have alarms.
        focusHost.attach(findViewById<WebView>(com.getcapacitor.android.R.id.webview))
        super.load()
        configureAndroidIMEBridge()
        configureEditorWebView()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        focusHost.onNewIntent(intent)
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<String>,
        grantResults: IntArray,
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        focusHost.onPermissionResult(requestCode, grantResults)
    }

    override fun onStart() {
        super.onStart()
        pageRecovery.onStart()
        focusHost.onStart()
    }

    override fun onResume() {
        super.onResume()
        focusHost.onResume()
    }

    override fun onPause() {
        focusHost.onPause()
        super.onPause()
    }

    override fun onStop() {
        focusHost.onStop()
        pageRecovery.onStop()
        super.onStop()
    }

    override fun onDestroy() {
        networkWatcher.stop()
        focusHost.onDestroy()
        super.onDestroy()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean =
        focusHost.dispatchKeyEvent(event) || super.dispatchKeyEvent(event)

    private fun configureAndroidIMEBridge() {
        val trustedOrigin = normalizeAffineOrigin(bridge.localUrl)
        bridge.setWebViewClient(AffineWebViewClient(bridge, trustedOrigin))
        bridge.addWebViewListener(object : WebViewListener() {
            override fun onPageCommitVisible(view: WebView?, url: String?) {
                (view as? AffineEditorWebView)?.updateAndroidIMEBridge(url, trustedOrigin)
            }

            override fun onRenderProcessGone(webView: WebView?, detail: RenderProcessGoneDetail?): Boolean =
                pageRecovery.onPageGone()
        })

        (bridge.webView as? AffineEditorWebView)?.updateAndroidIMEBridge(
            bridge.webView.url ?: bridge.localUrl,
            trustedOrigin,
        )
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN) {
            bridge.webView.evaluateJavascript(
                "window.dispatchEvent(new Event('affine:memory-pressure'))",
                null,
            )
        }
    }

    private fun configureEditorWebView() {
        bridge.webView.apply {
            overScrollMode = View.OVER_SCROLL_NEVER
            isHorizontalScrollBarEnabled = false
            isVerticalScrollBarEnabled = false
            settings.apply {
                // Self-hosted servers on the local network may only speak http. Mixed content
                // cannot be allowed per host, so AffineWebViewClient and the web app's
                // cleartext guard refuse plain-text requests to hosts outside the local network.
                mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
            }
        }
    }

    override fun present() {
        lifecycleScope.launch {
            fab.show()
        }
    }

    override fun dismiss() {
        lifecycleScope.launch {
            fab.hide()
        }
    }

    /** The theme of the page. It can differ from the phone's. */
    private var pageIsDark: Boolean? = null

    override fun onThemeChanged(darkMode: Boolean) {
        lifecycleScope.launch {
            pageIsDark = darkMode
            paintWindow()
            fab.backgroundTintList = ColorStateList.valueOf(
                ContextCompat.getColor(
                    this@MainActivity,
                    if (darkMode) {
                        R.color.layer_background_primary_dark
                    } else {
                        R.color.layer_background_primary
                    }
                )
            )
        }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        // Capacitor paints the window in the phone's theme here.
        super.onConfigurationChanged(newConfig)
        paintWindow()
    }

    /** The window shows behind the clock and the navigation bar, because the page keeps clear of them. */
    private fun paintWindow() {
        val dark = pageIsDark ?: return
        window.decorView.setBackgroundColor(
            ContextCompat.getColor(
                this,
                if (dark) R.color.layer_background_primary_dark else R.color.layer_background_primary
            )
        )
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }
    }

    override fun getSystemNavBarHeight(): Int {
        // Capacitor's SystemBars listener on the decor view resizes the WebView
        // above the IME. Read the original insets without replacing that listener.
        val insets = ViewCompat.getRootWindowInsets(window.decorView) ?: return 0
        return px2dp(insets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom)
    }

    override fun onClick(v: View) {
        lifecycleScope.launch {
            webService.update(bridge)
            sseService.updateServer(bridge)
            graphQLService.updateServer(bridge)
            AIActivity.open(this@MainActivity)
        }
    }

}
