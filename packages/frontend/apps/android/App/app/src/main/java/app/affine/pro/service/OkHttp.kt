package app.affine.pro.service

import app.affine.pro.AFFiNEApp
import app.affine.pro.CapacitorConfig
import app.affine.pro.utils.LocalNetwork
import app.affine.pro.utils.dataStore
import app.affine.pro.utils.del
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch
import okhttp3.CookieJar
import okhttp3.OkHttpClient

object AuthHttp {
    val client = OkHttpClient.Builder()
        .cookieJar(CookieJar.NO_COOKIES)
        .addInterceptor(LocalNetwork.cleartextGuard)
        .addInterceptor {
            it.proceed(
                it.request()
                    .newBuilder()
                    .addHeader("x-affine-version", CapacitorConfig.getAffineVersion())
                    .build()
            )
        }
        .build()
}

/** Removes what older versions kept of the cookies of a server. */
object CookieStore {
    fun clearAuthCookies(host: String) {
        MainScope().launch(Dispatchers.IO) {
            AFFiNEApp.context().dataStore.del(host + "affine_user_id")
            AFFiNEApp.context().dataStore.del(host + "affine_csrf_token")
        }
    }
}
