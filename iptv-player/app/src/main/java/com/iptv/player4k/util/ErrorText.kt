package com.iptv.player4k.util

import android.content.Context
import com.iptv.player4k.R
import java.io.FileNotFoundException
import java.net.ConnectException
import java.net.NoRouteToHostException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import javax.net.ssl.SSLException

/** Erros de rede/lista em português claro (em vez de "No route to host", "HTTP 404"…). */
object ErrorText {
    fun friendly(ctx: Context, e: Throwable): String {
        // a causa mais interna costuma dizer o que aconteceu
        var t: Throwable = e
        while (t.cause != null && t.cause !== t && t !is UnknownHostException && t !is ConnectException) t = t.cause!!
        val raw = (e.message ?: "").trim()
        val http = Regex("""HTTP (\d{3})""").find(raw)?.groupValues?.get(1)?.toIntOrNull()
        return when {
            e is UnknownHostException || t is UnknownHostException -> ctx.getString(R.string.err_net_host)
            e is NoRouteToHostException || t is NoRouteToHostException ||
                e is ConnectException || t is ConnectException -> ctx.getString(R.string.err_net_connect)
            e is SocketTimeoutException || t is SocketTimeoutException -> ctx.getString(R.string.err_net_timeout)
            e is SSLException || t is SSLException -> ctx.getString(R.string.err_net_ssl)
            e is FileNotFoundException -> ctx.getString(R.string.err_file_access)
            http == 401 || http == 403 || http == 884 -> ctx.getString(R.string.err_http_denied, http)
            http == 404 -> ctx.getString(R.string.err_http_404)
            http != null && http >= 500 -> ctx.getString(R.string.err_http_server, http)
            http != null -> ctx.getString(R.string.err_http_other, http)
            raw.isNotEmpty() -> raw
            else -> ctx.getString(R.string.err_unknown)
        }
    }
}
