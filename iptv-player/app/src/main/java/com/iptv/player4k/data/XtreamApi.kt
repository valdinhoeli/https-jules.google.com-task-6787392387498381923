package com.iptv.player4k.data

import com.google.gson.JsonArray
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import com.google.gson.stream.JsonReader
import com.google.gson.stream.JsonToken
import okhttp3.Request
import java.io.File
import java.io.IOException
import java.io.Reader
import java.net.URLEncoder

/** Cliente da API Xtream Codes (player_api.php) para filmes, séries e guia. */
class XtreamApi(creds: XtreamCreds, userAgent: String = "") {
    constructor(p: Playlist) : this(
        XtreamCreds(Playlist.normalizeServer(p.server), p.username.trim(), p.password.trim()), p.userAgent,
    )

    val base = creds.server.trimEnd('/')
    private val user = creds.username
    private val pass = creds.password
    private val userAgent = com.iptv.player4k.util.HeaderText.value(userAgent).ifBlank { Http.DEFAULT_USER_AGENT }

    fun apiUrl(action: String, extra: String = "") =
        "$base/player_api.php?username=${enc(user)}&password=${enc(pass)}&action=$action$extra"

    // usuário/senha/id vão como segmentos do caminho: codificados ("p#2" não vira fragmento)
    fun movieUrl(id: String, ext: String?) = "$base/movie/${seg(user)}/${seg(pass)}/${seg(id)}.${ext.orDefault()}"
    fun episodeUrl(id: String, ext: String?) = "$base/series/${seg(user)}/${seg(pass)}/${seg(id)}.${ext.orDefault()}"
    fun xmltvUrl() = "$base/xmltv.php?username=${enc(user)}&password=${enc(pass)}"

    /** Extensão vinda do painel: só letras/números ("mp4?token=x#frag" -> "mp4"). */
    private fun String?.orDefault() = this?.trim()?.trimStart('.')?.takeWhile { it.isLetterOrDigit() }
        ?.take(8)?.takeIf { it.isNotEmpty() } ?: "mp4"

    /** Baixa a resposta para [dest]; [wrap] permite gravar cifrado. */
    fun download(action: String, dest: File, wrap: (java.io.OutputStream) -> java.io.OutputStream = { it }) {
        val tmp = File(dest.path + ".tmp")
        Http.playlistClient.newCall(request(apiUrl(action))).execute().use { r ->
            if (!r.isSuccessful) throw IOException("HTTP ${r.code}")
            val body = r.body ?: throw IOException("Resposta vazia")
            body.byteStream().use { i -> wrap(tmp.outputStream()).use { o -> i.copyTo(o) } }
        }
        if (!tmp.renameTo(dest)) { tmp.copyTo(dest, true); tmp.delete() }
    }

    fun fetchString(action: String, extra: String): String =
        Http.playlistClient.newCall(request(apiUrl(action, extra))).execute().use { r ->
            if (!r.isSuccessful) throw IOException("HTTP ${r.code}")
            r.body?.string() ?: throw IOException("Resposta vazia")
        }

    /** Validade/situação da assinatura (player_api.php sem action). */
    fun accountInfo(): AccountInfo? = AccountInfo.parseXtream(rootInfo())

    /** player_api.php sem action: user_info (assinatura) e server_info (fuso do servidor). */
    fun rootInfo(): String {
        val url = "$base/player_api.php?username=${enc(user)}&password=${enc(pass)}"
        return Http.playlistClient.newCall(request(url)).execute().use { r ->
            if (!r.isSuccessful) throw IOException("HTTP ${r.code}")
            r.body?.string() ?: throw IOException("Resposta vazia")
        }
    }

    /** Canais com replay (get_live_streams lido em streaming: listas com dezenas de milhares de canais). */
    fun archiveDays(): Map<String, Int> =
        Http.playlistClient.newCall(request(apiUrl("get_live_streams"))).execute().use { r ->
            if (!r.isSuccessful) throw IOException("HTTP ${r.code}")
            val body = r.body ?: throw IOException("Resposta vazia")
            parseArchive(body.charStream())
        }

    private fun request(url: String) = Request.Builder().url(url).header("User-Agent", userAgent).build()

    companion object {
        private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")
        /** Codifica um segmento de caminho (espaço = %20, não "+"). */
        internal fun seg(s: String) = URLEncoder.encode(s, "UTF-8").replace("+", "%20")

        // ------------- leitura em streaming das listas grandes -------------

        /**
         * Valor simples de um campo; em array pega o primeiro valor. Arrays aninhados demais
         * (painel defeituoso/malicioso com milhares de "[") são pulados sem recursão.
         */
        private fun readScalar(jr: JsonReader, depth: Int = 0): String? = when (jr.peek()) {
            JsonToken.STRING, JsonToken.NUMBER -> jr.nextString()
            JsonToken.BOOLEAN -> jr.nextBoolean().toString()
            JsonToken.NULL -> { jr.nextNull(); null }
            JsonToken.BEGIN_ARRAY -> if (depth >= 3) { jr.skipValue(); null } else {
                var first: String? = null
                jr.beginArray()
                while (jr.hasNext()) {
                    val v = readScalar(jr, depth + 1)
                    if (first == null && !v.isNullOrBlank()) first = v
                }
                jr.endArray()
                first
            }
            else -> { jr.skipValue(); null }
        }

        private fun readFlat(jr: JsonReader): Map<String, String?> {
            val m = HashMap<String, String?>(32)
            jr.beginObject()
            while (jr.hasNext()) m[jr.nextName()] = readScalar(jr)
            jr.endObject()
            return m
        }

        /** Lê um array de objetos (ou objeto de objetos, usado por alguns painéis). */
        private fun forEachObject(r: Reader, block: (Map<String, String?>) -> Unit) {
            // resposta vazia, cortada ou com lixo (painel sobrecarregado): fica com o que deu para ler,
            // em vez de derrubar o catálogo inteiro (filmes e séries)
            try {
                forEachObjectStrict(r, block)
            } catch (e: java.io.IOException) {
                Unit
            } catch (e: IllegalStateException) {
                Unit
            } catch (e: NumberFormatException) {
                Unit
            } catch (e: StackOverflowError) {
                Unit
            }
        }

        private fun forEachObjectStrict(r: Reader, block: (Map<String, String?>) -> Unit) {
            val jr = JsonReader(r)
            jr.isLenient = true
            when (jr.peek()) {
                JsonToken.BEGIN_ARRAY -> {
                    jr.beginArray()
                    while (jr.hasNext()) {
                        if (jr.peek() == JsonToken.BEGIN_OBJECT) block(readFlat(jr)) else jr.skipValue()
                    }
                    jr.endArray()
                }
                JsonToken.BEGIN_OBJECT -> {
                    jr.beginObject()
                    while (jr.hasNext()) {
                        jr.nextName()
                        if (jr.peek() == JsonToken.BEGIN_OBJECT) block(readFlat(jr)) else jr.skipValue()
                    }
                    jr.endObject()
                }
                else -> Unit
            }
        }

        /** id → dias de replay dos canais com "tv_archive" ligado. */
        fun parseArchive(r: Reader): Map<String, Int> {
            val out = HashMap<String, Int>()
            forEachObject(r) { o ->
                val id = o["stream_id"]?.trim()?.takeIf { it.isNotEmpty() } ?: return@forEachObject
                val on = o["tv_archive"]?.trim()
                if (on != "1" && on != "true") return@forEachObject
                val d = o["tv_archive_duration"]?.trim()?.toDoubleOrNull()?.toInt() ?: 0
                out[id] = d.coerceIn(1, 30)
            }
            return out
        }

        fun parseCategories(r: Reader): Map<String, String> {
            val out = LinkedHashMap<String, String>()
            forEachObject(r) { m ->
                val id = m["category_id"] ?: return@forEachObject
                out[id] = m["category_name"]?.trim()?.ifEmpty { null } ?: "Outros"
            }
            return out
        }

        fun parseVodStreams(r: Reader, cats: Map<String, String>, api: XtreamApi): List<VodItem> {
            val out = ArrayList<VodItem>()
            forEachObject(r) { m ->
                val id = m["stream_id"] ?: return@forEachObject
                val raw = (m["name"] ?: m["title"])?.trim()?.takeIf { it.isNotEmpty() } ?: return@forEachObject
                val (title, year) = LibraryBuilder.splitYear(raw)
                out += VodItem(
                    id = "x:$id",
                    name = title,
                    url = api.movieUrl(id, m["container_extension"]),
                    poster = m["stream_icon"]?.takeIf { it.startsWith("http") },
                    category = cats[m["category_id"]] ?: "Outros",
                    year = year ?: m["year"]?.take(4)?.takeIf { it.all(Char::isDigit) },
                    rating = rating(m["rating"]),
                    added = m["added"]?.toLongOrNull() ?: 0L,
                    xtreamId = id.toIntOrNull(),
                    age = ageOf(AGE_KEYS.firstNotNullOfOrNull { k -> m[k]?.takeIf { it.isNotBlank() } }),
                    trailer = com.iptv.player4k.util.Trailer.youtubeId(m["youtube_trailer"] ?: m["trailer"]),
                )
            }
            return out
        }

        fun parseSeries(r: Reader, cats: Map<String, String>): List<SeriesItem> {
            val out = ArrayList<SeriesItem>()
            forEachObject(r) { m ->
                val id = m["series_id"] ?: return@forEachObject
                val raw = m["name"]?.trim()?.takeIf { it.isNotEmpty() } ?: return@forEachObject
                val (title, year) = LibraryBuilder.splitYear(raw)
                out += SeriesItem(
                    id = "xs:$id",
                    name = title,
                    poster = m["cover"]?.takeIf { it.startsWith("http") },
                    category = cats[m["category_id"]] ?: "Outros",
                    year = year ?: yearOf(m["releaseDate"] ?: m["release_date"]),
                    rating = rating(m["rating"]),
                    added = m["last_modified"]?.toLongOrNull() ?: 0L,
                    xtreamId = id.toIntOrNull(),
                    plot = m["plot"]?.takeIf { it.isNotBlank() },
                    genre = m["genre"]?.takeIf { it.isNotBlank() },
                    backdrop = m["backdrop_path"]?.takeIf { it.startsWith("http") },
                    age = ageOf(AGE_KEYS.firstNotNullOfOrNull { k -> m[k]?.takeIf { it.isNotBlank() } }),
                    trailer = com.iptv.player4k.util.Trailer.youtubeId(m["youtube_trailer"] ?: m["trailer"]),
                )
            }
            return out
        }

        private fun ageOf(s: String?): Int? = com.iptv.player4k.security.AgeRating.parse(s)

        /** Campos em que os painéis Xtream costumam mandar a classificação indicativa. */
        private val AGE_KEYS = listOf(
            "age", "mpaa_rating", "rating_mpaa", "certification", "classification", "age_rating",
            "content_rating", "parental_rating", "certificate", "rating_age", "classificacao",
        )

        private fun rating(s: String?): Float? = s?.replace(',', '.')?.toFloatOrNull()?.takeIf { it > 0f }

        // ------------- detalhes (respostas pequenas) -------------

        private fun JsonElement?.str(): String? = when {
            this == null || isJsonNull -> null
            isJsonPrimitive -> asString.takeIf { it.isNotBlank() }
            // só o primeiro nível do array (arrays aninhados demais não descem por recursão)
            isJsonArray -> asJsonArray.firstNotNullOfOrNull { e ->
                if (e != null && e.isJsonPrimitive) e.asString.takeIf { it.isNotBlank() } else null
            }
            else -> null
        }

        private fun JsonElement?.obj(): JsonObject? = if (this != null && isJsonObject) asJsonObject else null

        private fun durationSecs(info: JsonObject?): Int {
            info ?: return 0
            info.get("duration_secs").str()?.toIntOrNull()?.let { return it }
            val d = info.get("duration").str() ?: return 0
            val parts = d.split(':').mapNotNull { it.trim().toIntOrNull() }
            return when (parts.size) {
                3 -> parts[0] * 3600 + parts[1] * 60 + parts[2]
                2 -> parts[0] * 60 + parts[1]
                1 -> parts[0] * 60
                else -> 0
            }
        }

        fun parseVodInfo(json: String): MediaDetails {
            val root = runCatching { JsonParser.parseString(json) }.getOrNull()?.obj() ?: return MediaDetails()
            val info = root.get("info").obj()
            return MediaDetails(
                plot = info?.get("plot").str() ?: info?.get("description").str(),
                cast = info?.get("cast").str() ?: info?.get("actors").str(),
                director = info?.get("director").str(),
                genre = info?.get("genre").str(),
                year = yearOf(info?.get("releasedate").str() ?: info?.get("release_date").str()),
                rating = rating(info?.get("rating").str()),
                durationSecs = durationSecs(info),
                backdrop = info?.get("backdrop_path").str()?.takeIf { it.startsWith("http") },
                poster = (info?.get("movie_image").str() ?: info?.get("cover_big").str())?.takeIf { it.startsWith("http") },
                age = ageOf(AGE_KEYS.firstNotNullOfOrNull { k -> info?.get(k).str()?.takeIf { it.isNotBlank() } }),
                trailer = trailerOf(info),
            )
        }

        private fun trailerOf(info: JsonObject?): String? =
            com.iptv.player4k.util.Trailer.youtubeId(info?.get("youtube_trailer").str() ?: info?.get("trailer").str())

        fun parseSeriesInfo(json: String, api: XtreamApi): MediaDetails {
            val root = runCatching { JsonParser.parseString(json) }.getOrNull()?.obj() ?: return MediaDetails()
            val info = root.get("info").obj()
            val episodes = ArrayList<Episode>()
            fun addEpisode(e: JsonObject, seasonKey: Int) {
                val id = e.get("id").str() ?: return
                val season = e.get("season").str()?.toIntOrNull() ?: seasonKey
                val num = e.get("episode_num").str()?.toIntOrNull() ?: (episodes.count { it.season == season } + 1)
                val ei = e.get("info").obj()
                val rawTitle = e.get("title").str() ?: "Episódio $num"
                val title = LibraryBuilder.parseEpisode(rawTitle)?.title?.takeIf { it.isNotBlank() } ?: rawTitle
                episodes += Episode(
                    id = id, season = season, number = num, title = title,
                    url = api.episodeUrl(id, e.get("container_extension").str()),
                    image = ei?.get("movie_image").str()?.takeIf { it.startsWith("http") },
                    plot = ei?.get("plot").str(),
                    durationSecs = durationSecs(ei),
                )
            }
            when (val eps = root.get("episodes")) {
                is JsonObject -> eps.entrySet().forEach { (k, v) ->
                    if (v is JsonArray) v.forEach { it.obj()?.let { e -> addEpisode(e, k.toIntOrNull() ?: 1) } }
                }
                is JsonArray -> eps.forEachIndexed { i, v ->
                    when (v) {
                        is JsonArray -> v.forEach { it.obj()?.let { e -> addEpisode(e, i + 1) } }
                        is JsonObject -> addEpisode(v, 1)
                        else -> Unit
                    }
                }
                else -> Unit
            }
            episodes.sortWith(compareBy({ it.season }, { it.number }))
            return MediaDetails(
                plot = info?.get("plot").str(),
                cast = info?.get("cast").str(),
                director = info?.get("director").str(),
                genre = info?.get("genre").str(),
                year = yearOf(info?.get("releaseDate").str() ?: info?.get("release_date").str()),
                rating = rating(info?.get("rating").str()),
                backdrop = info?.get("backdrop_path").str()?.takeIf { it.startsWith("http") },
                poster = info?.get("cover").str()?.takeIf { it.startsWith("http") },
                episodes = episodes,
                trailer = trailerOf(info),
                age = ageOf(AGE_KEYS.firstNotNullOfOrNull { k -> info?.get(k).str()?.takeIf { it.isNotBlank() } }),
            )
        }

        /** Ano (1900–2099) em "2019-03-01", "15/08/2019" ou "2019"; "N/A" e lixo dão null. */
        internal fun yearOf(s: String?): String? = s?.let { Regex("""(?<!\d)(19|20)\d{2}(?!\d)""").find(it)?.value }
    }
}
