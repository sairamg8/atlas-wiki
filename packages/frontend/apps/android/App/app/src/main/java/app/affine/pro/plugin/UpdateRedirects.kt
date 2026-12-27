package app.affine.pro.plugin

import java.net.URL

/**
 * GitHub Releases answers every download with a redirect: the feed's own host
 * first, then its asset CDN. Only these hops are followed, each over HTTPS. The
 * signature and SHA-256 checks protect the bytes; this list limits where they
 * may come from. Mirrors REDIRECT_HOSTS in apps/electron/src/main/atlas-update.ts.
 */
object UpdateRedirects {
    val HOSTS = setOf(
        "github.com",
        "objects.githubusercontent.com",
        "release-assets.githubusercontent.com",
    )
    const val MAX = 5

    fun requireHttps(url: URL) {
        require(url.protocol == "https" && url.userInfo == null) { "Use an HTTPS update feed" }
    }

    /** The URL to fetch after redirect number [hop] (0-based) from [current] to [location]. */
    fun next(current: URL, location: String?, hop: Int): URL {
        require(!location.isNullOrEmpty()) { "Release server sent a redirect without a target" }
        require(hop < MAX) { "Too many update redirects" }
        val target = URL(current, location)
        require(target.host in HOSTS) { "Update redirect to an untrusted host: ${target.host}" }
        requireHttps(target)
        return target
    }
}
