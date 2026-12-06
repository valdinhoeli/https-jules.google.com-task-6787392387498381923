package com.iptv.player4k.epg

import com.iptv.player4k.data.Channel
import com.iptv.player4k.util.Text
import java.util.concurrent.ConcurrentHashMap

class Programme(
    val start: Long,
    val stop: Long,
    val title: String,
    val desc: String?,
    /** marcas do XMLTV: [LIVE], [RERUN], [PREMIERE], [SPORT] */
    val flags: Int = 0,
) {
    val isLiveBroadcast get() = flags and LIVE != 0
    val isRerun get() = flags and RERUN != 0
    val isSport get() = flags and SPORT != 0
    val isFilm get() = flags and FILM != 0
    val isNovela get() = flags and NOVELA != 0

    companion object {
        /** <live/>: transmissão ao vivo */
        const val LIVE = 1
        /** <previously-shown/>: reprise */
        const val RERUN = 2
        /** <premiere/> ou <new/>: inédito */
        const val PREMIERE = 4
        /** <category> de esporte */
        const val SPORT = 8
        /** <category> de filme ou série (ficção) */
        const val FILM = 16
        /** <category> de novela */
        const val NOVELA = 32
    }

    fun isLive(t: Long = System.currentTimeMillis()) = t in start until stop
    fun progress(t: Long = System.currentTimeMillis()): Float =
        if (stop <= start) 0f else ((t - start).toFloat() / (stop - start)).coerceIn(0f, 1f)
    val minutes get() = ((stop - start) / 60_000L).toInt()
}

/** Guia de programação já filtrado para os canais da lista. */
class EpgData(
    /** id XMLTV (minúsculo) -> programas ordenados */
    internal val byId: Map<String, List<Programme>>,
    /** nome normalizado -> id XMLTV */
    internal val nameIndex: Map<String, String>,
    val updatedAt: Long,
    /** id XMLTV -> logo do canal (<icon src>) */
    internal val icons: Map<String, String> = emptyMap(),
) {
    private val resolved = ConcurrentHashMap<String, List<Programme>>()

    val channelCount get() = byId.size
    val isEmpty get() = byId.isEmpty()

    fun programmes(ch: Channel): List<Programme> =
        resolved.getOrPut(ch.url) { resolve(ch) }

    private fun resolve(ch: Channel): List<Programme> =
        idFor(ch)?.let { byId[it] } ?: emptyList()

    private val logos = ConcurrentHashMap<String, String>()

    /** Id do canal no guia: primeiro um que tenha programação; senão um que tenha só o logo. */
    private fun idFor(ch: Channel): String? {
        val tid = ch.tvgId?.lowercase()
        if (tid != null && tid in byId) return tid
        var onlyLogo = tid?.takeIf { it in icons }
        for (n in listOfNotNull(ch.tvgId, ch.tvgName, ch.name)) {
            val id = nameIndex[nameKey(n)] ?: continue
            if (id in byId) return id
            if (onlyLogo == null) onlyLogo = id
        }
        return onlyLogo
    }

    /** Logo do canal vindo do guia, para canais sem tvg-logo. */
    fun logo(ch: Channel): String? {
        // chamado no bind das listas e no desenho do guia: guarda a resposta ("" = sem logo)
        logos[ch.url]?.let { return it.ifEmpty { null } }
        val r = idFor(ch)?.let { icons[it] } ?: ch.tvgId?.lowercase()?.let { icons[it] }
        if (logos.size < 50_000) logos[ch.url] = r ?: ""
        return r
    }

    fun now(ch: Channel, t: Long = System.currentTimeMillis()): Programme? =
        programmes(ch).let { at(it, t)?.let { i -> it[i] } }

    fun next(ch: Channel, t: Long = System.currentTimeMillis()): Programme? {
        val list = programmes(ch)
        val i = firstEndingAfter(list, t)
        if (i >= list.size) return null
        return if (list[i].start <= t) list.getOrNull(i + 1) else list[i]
    }

    companion object {
        /** Índice do programa que contém [t], ou null. */
        fun at(list: List<Programme>, t: Long): Int? {
            val i = firstEndingAfter(list, t)
            return if (i < list.size && list[i].start <= t) i else null
        }

        /** Primeiro índice cujo término é posterior a [t] (busca binária). */
        fun firstEndingAfter(list: List<Programme>, t: Long): Int {
            var lo = 0
            var hi = list.size
            while (lo < hi) {
                val mid = (lo + hi) ushr 1
                if (list[mid].stop <= t) lo = mid + 1 else hi = mid
            }
            return lo
        }

        private val brackets = Regex("""\[[^\[\]]{0,80}\]|\([^()]{0,80}\)|\{[^{}]{0,80}\}""")
        private val prefix = Regex("""^[a-z]{2,3}\s*[:|\-]\s*""")
        private val quality = Regex(
            """(?<![a-z0-9])(fhd|uhd|hd|sd|4k|8k|hevc|h265|h264|1080p?|720p?|2160p?|hdr|alt|alt\d|backup|bkp|br|pt|ptbr|tv|canal|channel|ao vivo|live|24h|\d+fps|60fps|\+1)(?![a-z0-9])"""
        )
        // guias públicos põem a cidade na frente: "São Paulo/SP  AMC", "Sao.Paulo/SP..AMC.br"
        private val city = Regex("""^[a-z .'\-]{2,40}/[a-z]{2}[\s.]+""")
        private val tld = Regex("""\.(br|pt|us|uk|es|ar|mx|fr|de|it|tv|com)(\.[a-z]{2})?$""")
        private val nonAlnum = Regex("[^a-z0-9]")
        // letras sobrescritas usadas em listas ("ᴴᴰ", "ᶠᴴᴰ", "²") viram letras normais na normalização
        private val superscripts = mapOf('ᴴ' to 'h', 'ᴰ' to 'd', 'ᶠ' to 'f', 'ᵁ' to 'u', '²' to '2', '³' to '3', '⁴' to '4', 'ᴷ' to 'k')

        /** "BR: Globo SP FHD [H265]" -> "globosp";  "Globo.br" -> "globo" */
        /** chaves já calculadas: o mesmo nome passa pelo guia, pelas versões do canal e pela busca */
        private val keyMemo = java.util.concurrent.ConcurrentHashMap<String, String>()

        fun nameKey(s0: String): String {
            keyMemo[s0]?.let { return it }
            val k = computeKey(s0)
            if (keyMemo.size < 250_000) keyMemo[s0] = k
            return k
        }

        private fun computeKey(s0: String): String {
            // nomes de canal reais têm poucas dezenas de letras; corta lixo enorme antes das regex
            val s = if (s0.length > 160) s0.substring(0, 160) else s0
            // troca letras sobrescritas ("ᴴᴰ") sem criar uma lista de caracteres (roda para cada canal)
            val plain = if (s.none { it in superscripts }) s
            else buildString(s.length) { for (c in s) append(superscripts[c] ?: c) }
            val norm = Text.normalize(plain)
            var k = brackets.replace(norm, " ").trim()
            k = tld.replace(k, "")
            k = city.replace(k, "")
            k = prefix.replace(k, "")
            k = k.replace('_', ' ').replace('.', ' ').replace('-', ' ')
            k = quality.replace(k, " ")
            val out = nonAlnum.replace(k, "")
            return out.ifEmpty { nonAlnum.replace(norm, "") }
        }
    }
}
