package com.iptv.player4k.data

import org.json.JSONObject
import java.io.BufferedReader
import java.net.URLDecoder

/**
 * Parser tolerante de listas M3U / M3U8 estendidas (formato IPTV).
 *
 * Suporta: atributos do #EXTINF (tvg-id, tvg-name, tvg-logo, group-title…),
 * #EXTGRP, #EXTVLCOPT (http-user-agent / http-referrer / http-origin),
 * #EXTHTTP (JSON de cabeçalhos) e cabeçalhos no estilo Kodi após "|" na URL.
 */
class M3uResult(val channels: List<Channel>, val tvgUrls: List<String>)

object M3uParser {
    /** chave="valor", chave='valor' ou chave=valor (listas antigas e painéis variados). */
    // o lookbehind só deixa começar no início de uma palavra e os quantificadores possessivos não
    // voltam atrás: tempo linear mesmo numa linha enorme sem "=" (antes era quadrático)
    private val attrRegex = Regex("""(?<![A-Za-z0-9_\-])([A-Za-z0-9_\-]++)\s*+=\s*+(?:"([^"]*+)"|'([^']*+)'|([^\s,"']++))""")
    /** Tetos: linha absurda é descartada; campos são cortados (evita falta de memória em TV Box). */
    private const val MAX_LINE = 64 * 1024
    private const val MAX_NAME = 300
    private const val MAX_URL = 8 * 1024
    private const val MAX_TEXT = 2000
    private fun MatchResult.attrValue(): String =
        groups[2]?.value ?: groups[3]?.value ?: groups[4]?.value ?: ""
    /** Palavras de canal como palavra inteira ("canal" não casa "Canalhas"). */
    private val liveRe = Regex("""(?<![a-z0-9])(canais|canal|24h|24 h|24 horas|ao vivo|live)(?![a-z0-9])""")
    /** Entrada relativa à pasta da lista: "canais/1.m3u8", "../vod/filme.mp4". */
    private val relativeRe = Regex("""^[\w.\-~%+]+(/[\w.\-~%+ ()]+)*\.(m3u8|ts|mp4|mkv|avi|mov|m4v|mpd|webm)(\?.*)?$""", RegexOption.IGNORE_CASE)
    private val seriesWords = listOf("serie", "series", "temporada", "season")
    private val movieWords = listOf("filme", "movie", "vod", "cinema", "lancamento")
    private val vodExt = listOf(".mp4", ".mkv", ".avi", ".mov", ".wmv", ".m4v")

    /** [baseUrl]: endereço da própria lista, para resolver entradas relativas ("canais/1.m3u8"). */
    fun parse(reader: BufferedReader, defaultGroup: String = "Sem grupo", baseUrl: String? = null): M3uResult {
        val out = ArrayList<Channel>(2048)
        val tvgUrls = LinkedHashSet<String>()
        var title: String? = null
        var attrs: Map<String, String> = emptyMap()
        var extGroup: String? = null
        val headers = LinkedHashMap<String, String>()

        boundedLines(reader).forEach { raw ->
            val line = raw.trim().removePrefix("\uFEFF")
            when {
                line.isEmpty() -> Unit
                line.startsWith("#EXTM3U", ignoreCase = true) -> {
                    attrRegex.findAll(line).forEach { m ->
                        if (m.groupValues[1].lowercase() in setOf("url-tvg", "x-tvg-url", "tvg-url", "url-epg", "epg-url", "x-epg-url")) {
                            m.attrValue().split(',', ' ', ';', '|').map { it.trim() }
                                .filter { it.startsWith("http", true) }.forEach { tvgUrls += it }
                        }
                    }
                }
                line.startsWith("#EXTINF", ignoreCase = true) -> {
                    if (title != null) {
                        // o #EXTINF anterior ficou sem URL: grupo e cabeçalhos dele não passam para este
                        headers.clear()
                        extGroup = null
                    }
                    val (t, a) = parseExtInf(line)
                    title = t
                    attrs = a
                    (a["user-agent"] ?: a["http-user-agent"])?.let { headers["User-Agent"] = it }
                    (a["http-referrer"] ?: a["referrer"] ?: a["http-referer"])?.let { headers["Referer"] = it }
                }
                line.startsWith("#EXTGRP:", ignoreCase = true) ->
                    extGroup = line.substringAfter(':').trim().ifEmpty { null }
                line.startsWith("#EXTVLCOPT:", ignoreCase = true) -> {
                    val kv = line.substringAfter(':')
                    val key = kv.substringBefore('=').trim().lowercase()
                    val value = kv.substringAfter('=', "").trim()
                    if (value.isNotEmpty()) when (key) {
                        "http-user-agent" -> headers["User-Agent"] = value
                        "http-referrer", "http-referer" -> headers["Referer"] = value
                        "http-origin" -> headers["Origin"] = value
                    }
                }
                line.startsWith("#EXTHTTP:", ignoreCase = true) -> runCatching {
                    val o = JSONObject(line.substringAfter(':'))
                    o.keys().forEach { k -> headers[canonicalHeader(k)] = o.optString(k) }
                }
                line.startsWith("#") -> Unit
                else -> {
                    val (rawUrl, urlHeaders) = splitUrl(line)
                    val url = if (rawUrl.isNotEmpty() && !looksLikeUrl(rawUrl) && relativeRe.matches(rawUrl)) resolve(baseUrl, rawUrl) else rawUrl
                    if (url.isNotEmpty() && url.length <= MAX_URL && (looksLikeUrl(url) || relativeRe.matches(url))) {
                        headers.putAll(urlHeaders)
                        val name = (title?.takeIf { it.isNotBlank() }
                            ?: attrs["tvg-name"]?.takeIf { it.isNotBlank() }
                            ?: nameFromUrl(url)).take(MAX_NAME)
                        val group = (attrs["group-title"]?.trim()?.takeIf { it.isNotEmpty() }
                            ?: extGroup ?: defaultGroup).take(MAX_NAME)
                        out += Channel(
                            name = name.trim(),
                            url = url,
                            logo = (attrs["tvg-logo"] ?: attrs["logo"])?.trim()?.takeIf { it.isNotEmpty() && it.length <= MAX_URL },
                            group = group,
                            tvgId = attrs["tvg-id"]?.takeIf { it.isNotBlank() }?.take(MAX_NAME),
                            headers = if (headers.isEmpty()) emptyMap() else com.iptv.player4k.util.HeaderText.clean(headers),
                            kind = classify(url, group, name),
                            tvgName = attrs["tvg-name"]?.takeIf { it.isNotBlank() }?.take(MAX_NAME),
                            trailer = com.iptv.player4k.util.Trailer.youtubeId(
                                attrs["trailer"] ?: attrs["tvg-trailer"] ?: attrs["youtube-trailer"] ?: attrs["youtube_trailer"]
                            ),
                            description = (attrs["plot"] ?: attrs["description"] ?: attrs["tvg-description"]
                                ?: attrs["tvg-plot"] ?: attrs["desc"] ?: attrs["synopsis"] ?: attrs["sinopse"])
                                ?.trim()?.takeIf { it.length > 3 }?.take(MAX_TEXT),
                            age = com.iptv.player4k.security.AgeRating.parse(
                                attrs["tvg-rating"] ?: attrs["rating"] ?: attrs["parental-rating"] ?: attrs["age"]
                            ),
                        )
                    }
                    title = null
                    attrs = emptyMap()
                    extGroup = null
                    headers.clear()
                }
            }
        }
        return M3uResult(out, tvgUrls.toList())
    }

    /**
     * Ao vivo, filme ou série — sem misturar canais com filmes/séries.
     *
     * 1. O caminho do Xtream manda (/series/, /movie/, /live/).
     * 2. Arquivo de vídeo (.mp4, .mkv…) nunca é canal: é filme, ou série se tiver episódio.
     * 3. Transmissão (.ts, .m3u8 ou sem extensão) é canal, a não ser que haja prova forte de
     *    que é VOD: S01E02/1x02 no nome, "Episódio 3" num grupo de séries ou um ano "(2021)"
     *    num grupo de filmes. Assim "HBO" ou "Telecine" num grupo "Filmes" continuam canais,
     *    e "Filmes 24h" / "Séries 24 horas" também.
     */
    fun classify(url: String, group: String, name: String): ContentKind {
        val u = url.lowercase()
        if ("/series/" in u) return ContentKind.SERIES
        if ("/movie/" in u || "/movies/" in u) return ContentKind.MOVIE
        if ("/live/" in u) return ContentKind.LIVE
        val g = " " + com.iptv.player4k.util.Text.normalize(group) + " "
        val n = " " + com.iptv.player4k.util.Text.normalize(name) + " "
        val seriesGroup = seriesWords.any { it in g }
        val path = u.substringBefore('?').substringBefore('|').substringBefore('#')
        val movieGroup = movieWords.any { it in g }
        val hasYear = LibraryBuilder.splitYear(name).second != null
        if (vodExt.any { path.endsWith(it) }) {
            // "John Wick: Capítulo 4 (2023)" num grupo de filmes continua filme;
            // "Episódio 3" solto só vira série fora de grupo de filmes e sem ano
            val looseEpisode = LibraryBuilder.hasEpisodeWord(name) && !movieGroup && !hasYear
            return if (LibraryBuilder.hasStrongEpisodeMarker(name) || looseEpisode ||
                (seriesGroup && !movieGroup)
            ) ContentKind.SERIES else ContentKind.MOVIE
        }
        // a partir daqui é transmissão (.ts / .m3u8 / sem extensão)
        if (liveRe.containsMatchIn(g)) return ContentKind.LIVE
        // ano num grupo de filmes vence palavras de canal no nome ("Live by Night (2016)")
        if (movieGroup && hasYear && !LibraryBuilder.hasStrongEpisodeMarker(name)) return ContentKind.MOVIE
        if (liveRe.containsMatchIn(n)) return ContentKind.LIVE
        if (LibraryBuilder.hasStrongEpisodeMarker(name)) return ContentKind.SERIES
        if (seriesGroup && LibraryBuilder.hasEpisodeWord(name)) return ContentKind.SERIES
        return ContentKind.LIVE
    }

    /** Separa os atributos e o título do #EXTINF, respeitando vírgulas entre aspas. */
    internal fun parseExtInf(line: String): Pair<String, Map<String, String>> {
        val body = line.substring(line.indexOf(':') + 1)
        // aspas duplas valem em qualquer lugar; aspas simples só abrem logo depois de "="
        // (um apóstrofo solto, como em D'Angelo, não "engole" a vírgula do título)
        var quote = 0.toChar()
        var comma = -1
        var prev = ' '
        for (i in body.indices) {
            val c = body[i]
            if (quote != 0.toChar()) { if (c == quote) quote = 0.toChar() }
            else if (c == '"') quote = c
            else if (c == '\'' && prev == '=') quote = c
            else if (c == ',') { comma = i; break }
            if (c != ' ') prev = c
        }
        val meta = if (comma >= 0) body.substring(0, comma) else body
        val title = if (comma >= 0) body.substring(comma + 1).trim() else ""
        val attrs = HashMap<String, String>()
        attrRegex.findAll(meta).forEach { attrs[it.groupValues[1].lowercase()] = it.attrValue() }
        return title to attrs
    }

    /** "http://x/y.m3u8|User-Agent=abc&Referer=def" -> (url, headers) */
    internal fun splitUrl(line: String): Pair<String, Map<String, String>> {
        val pipe = line.indexOf('|')
        if (pipe < 0) return line.trim() to emptyMap()
        val url = line.substring(0, pipe).trim()
        val h = HashMap<String, String>()
        line.substring(pipe + 1).split('&').forEach { part ->
            val k = part.substringBefore('=').trim()
            val v = part.substringAfter('=', "").trim()
            if (k.isNotEmpty() && v.isNotEmpty()) {
                h[canonicalHeader(k)] = runCatching { URLDecoder.decode(v, "UTF-8") }.getOrDefault(v)
            }
        }
        return url to h
    }

    private fun canonicalHeader(k: String): String = when (k.lowercase()) {
        "user-agent", "useragent" -> "User-Agent"
        "referer", "referrer" -> "Referer"
        "origin" -> "Origin"
        "cookie" -> "Cookie"
        else -> k
    }

    private fun looksLikeUrl(s: String): Boolean {
        val i = s.indexOf("://")
        return i in 2..12 || s.startsWith("/")
    }

    /**
     * Linhas da lista com teto de tamanho: o que passar de [MAX_LINE] é descartado até o fim da
     * linha (uma "linha" de 50 MB não vira uma String de 50 MB).
     */
    private fun boundedLines(r: BufferedReader): Sequence<String> = sequence {
        val sb = StringBuilder(256)
        var tooLong = false
        val buf = CharArray(16 * 1024)
        while (true) {
            val n = r.read(buf)
            if (n < 0) break
            for (i in 0 until n) {
                val c = buf[i]
                if (c == '\n' || c == '\r') {
                    if (!tooLong && sb.isNotEmpty()) yield(sb.toString())
                    sb.setLength(0); tooLong = false
                } else if (!tooLong) {
                    if (sb.length >= MAX_LINE) { tooLong = true; sb.setLength(0) } else sb.append(c)
                }
            }
        }
        if (!tooLong && sb.isNotEmpty()) yield(sb.toString())
    }

    /** Resolve uma entrada relativa pela URL da lista; sem base, fica como veio. */
    private fun resolve(base: String?, rel: String): String {
        if (base.isNullOrBlank() || !base.startsWith("http", true)) return rel
        return runCatching { java.net.URI(base.substringBefore('|')).resolve(rel.replace(" ", "%20")).toString() }.getOrDefault(rel)
    }

    private fun nameFromUrl(url: String): String =
        url.substringBefore('?').trimEnd('/').substringAfterLast('/').ifEmpty { url }
}
