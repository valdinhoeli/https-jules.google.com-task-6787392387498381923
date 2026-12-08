package com.iptv.player4k.record

import okhttp3.Call
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.IOException
import java.io.OutputStream

/**
 * Grava um canal ao vivo num arquivo .ts: lê o stream MPEG-TS direto (Xtream "/live/…ts") ou,
 * em canal HLS (.m3u8), baixa os segmentos novos um a um e junta todos no mesmo arquivo.
 * Conexão que cai é reaberta sozinha e a gravação continua no mesmo arquivo.
 *
 * Bloqueante: roda numa thread própria; [stop] interrompe.
 */
class StreamRecorder(
    private val client: OkHttpClient,
    private val url: String,
    private val headers: Map<String, String>,
    private val userAgent: String,
) {
    @Volatile private var stopped = false
    @Volatile private var call: Call? = null
    /** bytes gravados */
    @Volatile var bytes = 0L
        private set

    fun stop() {
        stopped = true
        call?.cancel()
    }

    private fun request(u: String): Request = Request.Builder().url(u).apply {
        headers.forEach { (k, v) -> runCatching { header(k, v) } }
        header("User-Agent", userAgent)
    }.build()

    /** Grava até [stopAt] (relógio, ms) ou até [stop]. Lança IOException se nunca conseguir gravar. */
    fun record(out: OutputStream, stopAt: Long) {
        var failures = 0
        var lastError: IOException? = null
        while (!stopped && System.currentTimeMillis() < stopAt) {
            val before = bytes
            try {
                recordOnce(out, stopAt)
            } catch (e: IOException) {
                if (stopped) break
                lastError = e
            } catch (e: UnsupportedOperationException) {
                throw IOException(e.message, e)
            }
            if (stopped || System.currentTimeMillis() >= stopAt) break
            failures = if (bytes > before) 0 else failures + 1
            // sem nada novo por ~2 min seguidos: o canal saiu do ar
            if (failures >= 40) throw lastError ?: IOException("O canal parou de enviar vídeo")
            sleep(if (failures == 0) 500L else 3_000L)
        }
        out.flush()
        if (bytes == 0L && !stopped) throw lastError ?: IOException("Nada foi gravado")
    }

    private fun recordOnce(out: OutputStream, stopAt: Long) {
        val c = client.newCall(request(url)).also { call = it }
        c.execute().use { r ->
            if (!r.isSuccessful) throw IOException("HTTP ${r.code}")
            val body = r.body ?: throw IOException("Resposta vazia")
            val type = body.contentType()?.toString()?.lowercase() ?: ""
            val finalUrl = r.request.url.toString()
            val path = finalUrl.substringBefore('?').lowercase()
            if ("mpegurl" in type || path.endsWith(".m3u8") || path.endsWith(".m3u")) {
                val text = body.string()
                if (!Hls.looksLike(text)) throw IOException("Playlist inválida")
                recordHls(out, stopAt, finalUrl, text)
                return
            }
            val src = body.byteStream()
            val buf = ByteArray(64 * 1024)
            var first = true
            while (!stopped && System.currentTimeMillis() < stopAt) {
                val n = src.read(buf)
                if (n < 0) break
                if (first && n > 0) {
                    first = false
                    // servidor mandou uma playlist sem dizer o tipo
                    if (Hls.looksLike(String(buf, 0, minOf(n, 16), Charsets.ISO_8859_1))) {
                        val text = String(buf, 0, n, Charsets.UTF_8) + src.readBytes().toString(Charsets.UTF_8)
                        recordHls(out, stopAt, finalUrl, text)
                        return
                    }
                }
                out.write(buf, 0, n)
                bytes += n
            }
        }
    }

    private fun fetchText(u: String): Pair<String, String> {
        val c = client.newCall(request(u)).also { call = it }
        return c.execute().use { r ->
            if (!r.isSuccessful) throw IOException("HTTP ${r.code}")
            (r.body?.string() ?: throw IOException("Resposta vazia")) to r.request.url.toString()
        }
    }

    private fun recordHls(out: OutputStream, stopAt: Long, firstUrl: String, firstText: String) {
        var plUrl = firstUrl
        var pl = Hls.parse(firstText, plUrl)
        if (pl.isMaster) {
            // melhor qualidade disponível
            plUrl = pl.variants.maxByOrNull { it.bandwidth }!!.url
            val (t, u) = fetchText(plUrl)
            plUrl = u
            pl = Hls.parse(t, plUrl)
        }
        var last = -1L
        val buf = ByteArray(64 * 1024)
        while (!stopped && System.currentTimeMillis() < stopAt) {
            pl.unsupported?.let { throw UnsupportedOperationException("Canal HLS $it: não dá para gravar") }
            // começo: só os últimos segmentos (perto do ao vivo), como os players fazem
            val fresh = if (last < 0) pl.segments.takeLast(3) else pl.segments.filter { it.seq > last }
            for (s in fresh) {
                if (stopped || System.currentTimeMillis() >= stopAt) return
                val c = client.newCall(request(s.url)).also { call = it }
                c.execute().use { r ->
                    if (!r.isSuccessful) throw IOException("HTTP ${r.code}")
                    val src = r.body?.byteStream() ?: throw IOException("Resposta vazia")
                    while (true) {
                        val n = src.read(buf)
                        if (n < 0) break
                        out.write(buf, 0, n)
                        bytes += n
                    }
                }
                last = s.seq
            }
            if (pl.ended) { stopped = true; return }
            sleep((pl.targetDurationSec * 1000L / 2).coerceIn(1_000L, 10_000L))
            if (stopped) return
            val (t, u) = fetchText(plUrl)
            pl = Hls.parse(t, u)
            // a playlist recomeçou a contagem (servidor reiniciou): segue do começo dela
            if (pl.segments.isNotEmpty() && pl.segments.last().seq < last) last = pl.segments.first().seq - 1
        }
    }

    private fun sleep(ms: Long) {
        val end = System.currentTimeMillis() + ms
        while (!stopped && System.currentTimeMillis() < end) Thread.sleep(minOf(200L, end - System.currentTimeMillis()).coerceAtLeast(1L))
    }
}
