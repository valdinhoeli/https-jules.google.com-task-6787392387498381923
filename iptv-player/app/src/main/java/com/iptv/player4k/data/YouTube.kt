package com.iptv.player4k.data

import com.iptv.player4k.util.Trailer
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.net.URI

/**
 * Canais do YouTube que transmitem ao vivo (jornais 24 h, rádios, TVs públicas…).
 *
 * Tocam só pelo player oficial do YouTube incorporado (sem extrair o vídeo): um canal vira a
 * playlist "ao vivo" dele (UULV…), cujo primeiro item é a transmissão atual (ou a última).
 * Ficam no grupo "YouTube" dos canais ao vivo, com as mesmas regras dos pais e dos perfis.
 */
object YouTube {
    const val GROUP = "YouTube"

    sealed class Target {
        /** canal pelo id fixo (UC + 22 caracteres) */
        data class ChannelId(val id: String) : Target()
        /** canal pelo @nome ou endereço personalizado (/c/…, /user/…): o id vem da página */
        data class Page(val path: String) : Target()
        /** um vídeo/transmissão específico */
        data class Video(val id: String) : Target()
    }

    class Entry(val name: String, val url: String, val logo: String? = null)

    private val CHANNEL_ID = Regex("^UC[A-Za-z0-9_-]{22}$")
    private val HANDLE = Regex("^@[A-Za-z0-9._-]{3,30}$")
    private val HOSTS = setOf("youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com",
        "youtu.be", "www.youtube-nocookie.com", "youtube-nocookie.com")

    fun isYoutube(url: String?): Boolean {
        if (url.isNullOrBlank()) return false
        val host = runCatching { URI(url.trim()).host?.lowercase() }.getOrNull() ?: return false
        return host in HOSTS
    }

    /** Entende um link (ou @nome, id do canal ou id do vídeo) colado pelo usuário. */
    fun parse(raw: String?): Target? {
        val s = raw?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        if (CHANNEL_ID.matches(s)) return Target.ChannelId(s)
        if (HANDLE.matches(s)) return Target.Page("/$s")
        if (!s.contains('/') && !s.contains('.')) return Trailer.youtubeId(s)?.let { Target.Video(it) }
        val withScheme = if (s.startsWith("http://", true) || s.startsWith("https://", true)) s else "https://$s"
        if (!isYoutube(withScheme)) return null
        val uri = runCatching { URI(withScheme) }.getOrNull() ?: return null
        val parts = uri.path.orEmpty().split('/').filter { it.isNotEmpty() }
        val first = parts.firstOrNull()
        if (uri.host.lowercase() != "youtu.be") {
            when {
                first == "channel" -> return parts.getOrNull(1)?.takeIf { CHANNEL_ID.matches(it) }?.let { Target.ChannelId(it) }
                first != null && HANDLE.matches(first) -> return Target.Page("/$first")
                (first == "c" || first == "user") && parts.size >= 2 -> return Target.Page("/$first/${parts[1]}")
            }
        }
        return Trailer.youtubeId(withScheme)?.let { Target.Video(it) }
    }

    /** Endereço guardado no canal (é ele que identifica o canal em favoritos/recentes). */
    fun urlOf(t: Target): String = when (t) {
        is Target.ChannelId -> "https://www.youtube.com/channel/${t.id}/live"
        is Target.Page -> "https://www.youtube.com${t.path}/live"
        is Target.Video -> Trailer.watchUrl(t.id)
    }

    /** Playlist "ao vivo" do canal: o primeiro vídeo é a transmissão atual. */
    fun livePlaylist(channelId: String): String = "UULV" + channelId.substring(2)

    /** O que o player incorpora: uma playlist (canal) ou um vídeo; null = precisa descobrir o id do canal. */
    sealed class Embed {
        data class Playlist(val list: String) : Embed()
        data class Video(val id: String) : Embed()
    }

    fun embedOf(url: String): Embed? = when (val t = parse(url)) {
        is Target.ChannelId -> Embed.Playlist(livePlaylist(t.id))
        is Target.Video -> Embed.Video(t.id)
        else -> null
    }

    /** Lido da página do canal: id fixo, nome e foto. */
    class PageInfo(val channelId: String, val title: String?, val image: String?)

    private val RX_EXTERNAL = Regex("\"externalId\":\"(UC[A-Za-z0-9_-]{22})\"")
    private val RX_CANONICAL = Regex("<link rel=\"canonical\" href=\"https://www\\.youtube\\.com/channel/(UC[A-Za-z0-9_-]{22})\"")
    private val RX_CHANNEL_META = Regex("<meta itemprop=\"(?:identifier|channelId)\" content=\"(UC[A-Za-z0-9_-]{22})\"")
    private val RX_OG_TITLE = Regex("<meta property=\"og:title\" content=\"([^\"]*)\"")
    private val RX_OG_IMAGE = Regex("<meta property=\"og:image\" content=\"([^\"]*)\"")

    fun parsePage(html: String): PageInfo? {
        val id = (RX_EXTERNAL.find(html) ?: RX_CANONICAL.find(html) ?: RX_CHANNEL_META.find(html))?.groupValues?.get(1) ?: return null
        val title = RX_OG_TITLE.find(html)?.groupValues?.get(1)?.let(::unescape)?.trim()?.takeIf { it.isNotEmpty() }
        val image = RX_OG_IMAGE.find(html)?.groupValues?.get(1)?.let(::unescape)?.takeIf { it.startsWith("https://") }
        return PageInfo(id, title, image)
    }

    private fun unescape(s: String) = s.replace("&quot;", "\"").replace("&#39;", "'").replace("&lt;", "<")
        .replace("&gt;", ">").replace("&amp;", "&")

    private fun get(url: String, timeoutSec: Long = 15): String? = runCatching {
        val req = Request.Builder().url(url)
            .header("User-Agent", "Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36")
            .header("Accept-Language", "pt-BR,pt;q=0.9")
            // sem a tela de consentimento de cookies (Europa)
            .header("Cookie", "SOCS=CAI")
            .build()
        Http.client.newBuilder().callTimeout(timeoutSec, java.util.concurrent.TimeUnit.SECONDS).build()
            .newCall(req).execute().use { r -> if (r.isSuccessful) r.body?.string() else null }
    }.getOrNull()

    /** Uma vez, ao adicionar: descobre id, nome e foto do canal. Bloqueia (chamar fora da thread da tela). */
    fun resolve(raw: String, name: String? = null): Entry? {
        val t = parse(raw) ?: return null
        val custom = name?.trim()?.takeIf { it.isNotEmpty() }
        return when (t) {
            is Target.Video -> {
                val title = get("https://www.youtube.com/oembed?format=json&url=" +
                    java.net.URLEncoder.encode(Trailer.watchUrl(t.id), "UTF-8"))
                    ?.let { runCatching { JSONObject(it) }.getOrNull() }
                    ?.let { it.optString("author_name").ifBlank { it.optString("title") } }?.takeIf { it.isNotBlank() }
                Entry(custom ?: title ?: t.id, urlOf(t), "https://i.ytimg.com/vi/${t.id}/hqdefault.jpg")
            }
            is Target.ChannelId -> {
                val info = get("https://www.youtube.com/channel/${t.id}")?.let(::parsePage)
                Entry(custom ?: info?.title ?: t.id, urlOf(t), info?.image)
            }
            is Target.Page -> {
                val info = get("https://www.youtube.com${t.path}")?.let(::parsePage) ?: return null
                Entry(custom ?: info.title ?: t.path.substringAfterLast('/'), urlOf(Target.ChannelId(info.channelId)), info.image)
            }
        }
    }

    private val RX_CANON_WATCH = Regex("<link rel=\"canonical\" href=\"https://www\\.youtube\\.com/watch\\?v=([A-Za-z0-9_-]{11})\"")
    private val RX_DETAILS_ID = Regex("\"videoDetails\":\\{\"videoId\":\"([A-Za-z0-9_-]{11})\"")
    private val RX_ANY_ID = Regex("\"videoId\":\"([A-Za-z0-9_-]{11})\"")

    /**
     * Página "/live" do canal: o vídeo da transmissão que está no ar agora. null = não está ao vivo
     * (ou a próxima live só está agendada): aí o player usa a playlist ao vivo do canal.
     */
    fun parseLivePage(html: String): String? {
        // live só agendada ("ao vivo em 20 horas"): os dados do vídeo principal dizem isUpcoming
        val details = html.indexOf("\"videoDetails\":{").takeIf { it >= 0 }?.let { html.substring(it, minOf(html.length, it + 6000)) }
        if (details?.contains("\"isUpcoming\":true") == true) return null
        RX_CANON_WATCH.find(html)?.let { return it.groupValues[1] }
        if (!html.contains("\"isLive\":true") && !html.contains("\"isLiveNow\":true")) return null
        return (RX_DETAILS_ID.find(html) ?: RX_ANY_ID.find(html))?.groupValues?.get(1)
    }

    /** Transmissão no ar agora (bloqueia: chamar fora da thread da tela). */
    fun currentLiveId(channelId: String): String? =
        get("https://www.youtube.com/channel/$channelId/live", timeoutSec = 8)?.let(::parseLivePage)

    /** Id do canal, quando o endereço é de um canal (não de um vídeo). */
    fun channelIdOf(url: String): String? = (parse(url) as? Target.ChannelId)?.id

    /** Foto do canal para os sugeridos (adicionados sem foto). */
    fun logoOf(url: String): String? {
        val t = parse(url) as? Target.ChannelId ?: return null
        return get("https://www.youtube.com/channel/${t.id}")?.let(::parsePage)?.image
    }

    /** Canais ao vivo 24 h, gratuitos e oficiais, colocados na primeira vez (dá para remover). */
    val SUGGESTED: List<Entry> = listOf(
        Entry("CNN Brasil", "https://www.youtube.com/channel/UCvdwhh_fDyWccR42-rReZLw/live"),
        Entry("Jovem Pan News", "https://www.youtube.com/channel/UCP391YRAjSOdM_bwievgaZA/live"),
        Entry("Record News", "https://www.youtube.com/channel/UCuiLR4p6wQ3xLEm15pEn1Xw/live"),
        Entry("SBT News", "https://www.youtube.com/channel/UC376n347Ob5Lwzq2WGzF1AA/live"),
        Entry("BandNews TV", "https://www.youtube.com/channel/UCoa-D_VfMkFrCYodrOC9-mA/live"),
        Entry("TV Cultura", "https://www.youtube.com/channel/UCjOJvvYe6tyEHY21OD33h8A/live"),
        Entry("TV Brasil", "https://www.youtube.com/channel/UCSv9d0kQegylHWpP83jWSQg/live"),
        Entry("CanalGov", "https://www.youtube.com/channel/UCjaWLFTNqLkq3ZY2BJ4NYRg/live"),
        Entry("Lofi Girl", "https://www.youtube.com/channel/UCSJ4gkVC6NrvII8umztf0Ow/live"),
    )

    fun toJson(list: List<Entry>): String = JSONArray().apply {
        list.forEach { e -> put(JSONObject().put("n", e.name).put("u", e.url).apply { e.logo?.let { put("l", it) } }) }
    }.toString()

    fun fromJson(json: String?): List<Entry> {
        if (json.isNullOrBlank()) return emptyList()
        val arr = runCatching { JSONArray(json) }.getOrNull() ?: return emptyList()
        return (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            val u = o.optString("u").takeIf { isYoutube(it) } ?: return@mapNotNull null
            Entry(o.optString("n").ifBlank { u }, u, o.optString("l").takeIf { it.startsWith("https://") })
        }
    }

    fun toChannels(list: List<Entry>): List<Channel> = list.map { Channel(it.name, it.url, it.logo, GROUP) }
}
