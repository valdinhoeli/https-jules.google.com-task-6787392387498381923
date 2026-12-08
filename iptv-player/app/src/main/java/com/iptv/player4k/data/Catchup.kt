package com.iptv.player4k.data

import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * Replay (catch-up) do painel Xtream: canais que guardam a programação dos últimos dias
 * ("tv_archive" em get_live_streams) e o endereço "/timeshift/" para tocar a partir de um horário.
 *
 * O horário pedido vai no fuso do servidor ("2026-12-08:21-30"); o fuso vem do player_api.php
 * (server_info: time_now × timestamp_now, ou o nome do fuso).
 */
class Catchup(
    val creds: XtreamCreds,
    /** id do canal no painel → dias guardados */
    val days: Map<String, Int>,
    /** fuso do servidor; null = diferença fixa [offsetMs] */
    val zone: TimeZone?,
    val offsetMs: Long,
    val loadedAt: Long = System.currentTimeMillis(),
) {
    /** Dias de replay do canal (0 = sem replay). */
    fun daysFor(url: String): Int {
        if (days.isEmpty()) return 0
        val id = streamIdOf(url, creds) ?: return 0
        return days[id] ?: 0
    }

    /** O canal guarda esse horário? (com 2 min de folga no fim do arquivo) */
    fun covers(url: String, startMs: Long, now: Long = System.currentTimeMillis()): Boolean {
        val d = daysFor(url)
        return d > 0 && startMs >= now - d * DAY_MS + 2 * 60_000L && startMs < now - 30_000L
    }

    /**
     * Endereço do replay a partir de [startMs] (minuto cheio, para baixo), indo até agora
     * (no máx. [MAX_MINUTES]; quando acabar o player pede o trecho seguinte).
     */
    fun url(channelUrl: String, startMs: Long, now: Long = System.currentTimeMillis()): Pair<String, Long>? {
        val id = streamIdOf(channelUrl, creds) ?: return null
        val start = startMs / 60_000L * 60_000L
        val minutes = ((now - start) / 60_000L + 1).coerceIn(1, MAX_MINUTES)
        val local = start + (zone?.getOffset(start)?.toLong() ?: offsetMs)
        val fmt = SimpleDateFormat("yyyy-MM-dd:HH-mm", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
        val base = creds.server.trimEnd('/')
        val seg = XtreamApi.seg(creds.username)
        val pass = XtreamApi.seg(creds.password)
        return "$base/timeshift/$seg/$pass/$minutes/${fmt.format(Date(local))}/$id.ts" to start
    }

    fun save(f: File) {
        f.parentFile?.mkdirs()
        val tmp = File(f.path + ".tmp")
        tmp.bufferedWriter().use { w ->
            w.write("v1\t${creds.server}\t${creds.username}\t${zone?.id ?: ""}\t$offsetMs\t$loadedAt\n")
            for ((id, d) in days) w.write("$id\t$d\n")
        }
        if (!tmp.renameTo(f)) { tmp.copyTo(f, true); tmp.delete() }
    }

    companion object {
        const val DAY_MS = 24 * 60 * 60_000L
        const val MAX_MINUTES = 240L

        private val idRe = Regex("""^https?://[^/?#]+(?:/[^?#]*)?/([^/?#]+)/([^/?#]+)/(\d+)(?:\.\w+)?(?:[?#].*)?$""", RegexOption.IGNORE_CASE)

        /** Id do canal no link Xtream ("…/live/usuário/senha/123.ts" ou "…/usuário/senha/123"). */
        fun streamIdOf(url: String, creds: XtreamCreds): String? {
            val u = url.substringBefore('|').trim()
            val m = idRe.find(u) ?: return null
            val host = { s: String -> s.substringAfter("://").substringBefore('/').lowercase(Locale.ROOT) }
            // mesmo servidor (sem a porta: alguns painéis entregam o vídeo por outra porta)
            if (host(u).substringBefore(':') != host(creds.server).substringBefore(':')) return null
            return m.groupValues[3]
        }

        /**
         * Fuso do servidor pelo server_info do player_api.php. Prefere o nome do fuso (acerta o
         * horário de verão nos dias anteriores) quando ele bate com o relógio informado.
         */
        fun zoneOf(rootJson: String): Pair<TimeZone?, Long> {
            val o = runCatching { com.google.gson.JsonParser.parseString(rootJson).asJsonObject }.getOrNull()
            val si = o?.get("server_info")?.takeIf { it.isJsonObject }?.asJsonObject
            fun s(k: String) = si?.get(k)?.takeIf { it.isJsonPrimitive }?.asString?.trim()
            val name = s("timezone")?.takeIf { it.isNotEmpty() }
            val zone = name?.let { n -> TimeZone.getTimeZone(n).takeIf { it.id == n || n == "GMT" || n == "UTC" } }
            val ts = s("timestamp_now")?.toLongOrNull()
            val local = s("time_now")?.let { t ->
                runCatching {
                    SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.parse(t)?.time
                }.getOrNull()
            }
            val measured = if (ts != null && local != null) {
                // em quartos de hora (o relógio do servidor anda alguns segundos fora)
                val raw = local - ts * 1000L
                Math.round(raw / (15 * 60_000.0)) * 15 * 60_000L
            } else null
            if (measured != null && kotlin.math.abs(measured) <= 14 * 60 * 60_000L) {
                if (zone != null && zone.getOffset(ts!! * 1000L).toLong() == measured) return zone to measured
                return null to measured
            }
            if (zone != null) return zone to zone.getOffset(System.currentTimeMillis()).toLong()
            // sem informação: o fuso do aparelho (painel costuma estar na mesma região)
            return TimeZone.getDefault() to TimeZone.getDefault().getOffset(System.currentTimeMillis()).toLong()
        }

        /** Canais com replay em get_live_streams (id → dias). */
        fun parseArchive(r: java.io.Reader): Map<String, Int> = XtreamApi.parseArchive(r)

        fun load(f: File, creds: XtreamCreds): Catchup? = runCatching {
            if (!f.exists()) return null
            f.bufferedReader().use { r ->
                val head = r.readLine()?.split('\t') ?: return null
                if (head.size < 6 || head[0] != "v1") return null
                if (head[1] != creds.server || head[2] != creds.username) return null
                val zone = head[3].takeIf { it.isNotEmpty() }?.let { TimeZone.getTimeZone(it) }
                val days = HashMap<String, Int>()
                r.forEachLine { line ->
                    val id = line.substringBefore('\t')
                    val d = line.substringAfter('\t', "").toIntOrNull()
                    if (id.isNotEmpty() && d != null) days[id] = d
                }
                Catchup(creds, days, zone, head[4].toLong(), head[5].toLong())
            }
        }.getOrNull()
    }
}
