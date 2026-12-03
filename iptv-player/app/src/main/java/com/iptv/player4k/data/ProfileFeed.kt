package com.iptv.player4k.data

import com.iptv.player4k.security.AgeRating
import com.iptv.player4k.security.ParentalRules

/**
 * "O que este perfil gosta de assistir", mostrado na frente de cada perfil na tela
 * "Quem está assistindo?": continuar assistindo, próximo episódio, episódio novo, canais que
 * ele assiste e mais títulos das categorias preferidas.
 *
 * A tela de perfis é vista por todos (inclusive crianças): só entra o que o próprio perfil pode
 * assistir (conteúdo liberado + regras dos pais) e nunca conteúdo adulto, de nenhum perfil.
 */
object ProfileFeed {
    enum class Kind { CONTINUE, NEXT_EPISODE, NEW_EPISODE, CHANNEL, MY_LIST, PICK, NEW }

    class Item(
        val kind: Kind,
        val title: String,
        /** capa em pé (filme/série) ou logo (canal) */
        val image: String?,
        /** imagem larga (fundo); sem ela usa [image] */
        val backdrop: String?,
        val progress: Float? = null,
        val movie: VodItem? = null,
        val series: SeriesItem? = null,
        val channel: Channel? = null,
        /** episódio a tocar (listas M3U, onde os episódios já são conhecidos) */
        val episode: Episode? = null,
        /** categoria (PICK) */
        val category: String? = null,
        val updatedAt: Long = 0L,
        /** nome salvo do último episódio visto ("Dark · T1:E2 · …") */
        val lastTitle: String? = null,
    ) {
        val key: String get() = movie?.let { "m:${it.id}" } ?: series?.let { "s:${it.id}" } ?: "c:${channel?.url}"
        val wideImage: String? get() = backdrop?.takeIf { it.isNotBlank() } ?: image?.takeIf { it.isNotBlank() }
    }

    class Input(
        val progress: Map<String, Progress>,
        val recents: List<String>,
        val favorites: Set<String>,
        val myList: Set<String>,
        val library: Library,
        val liveByUrl: Map<String, Channel>,
        /** null = perfil Principal (vê tudo) */
        val access: ProfileAccess?,
        val rules: ParentalRules,
        /** idade máxima mostrada na tela de perfis (17 = tudo menos adulto) */
        val publicMaxAge: Int = 17,
    )

    const val MAX = 14
    private const val MAX_CHANNELS = 4
    private const val MAX_HISTORY = 7
    private const val MAX_PICKS = 6

    /** Nunca aparece na tela de perfis: +18, categoria adulta ou nome adulto (ou acima de [max]). */
    private fun adult(age: Int?, group: String?, name: String?, max: Int): Boolean =
        AgeRating.isAdult(group) || AgeRating.isAdultName(name) || (age ?: AgeRating.fromTitle(name) ?: 0) > max

    fun build(input: Input): List<Item> {
        val lib = input.library
        val a = input.access
        val r = input.rules
        fun okMovie(m: VodItem) = (a == null || a.allowsMovie(m)) && !r.isBlocked(m.age, m.category, m.name) && !adult(m.age, m.category, m.name, input.publicMaxAge)
        fun okSeries(s: SeriesItem) = (a == null || a.allowsSeries(s)) && !r.isBlocked(s.age, s.category, s.name) && !adult(s.age, s.category, s.name, input.publicMaxAge)
        fun okChannel(c: Channel) = (a == null || a.allowsChannel(c)) && !r.isBlocked(c.age, c.group, c.name) && !adult(c.age, c.group, c.name, input.publicMaxAge)

        val out = ArrayList<Item>()
        val seen = HashSet<String>()
        fun add(i: Item) { if (out.size < MAX && seen.add(i.key)) out += i }

        // ---- filmes e séries do histórico (mais recentes primeiro) ----
        val history = input.progress.values.sortedByDescending { it.updatedAt }
        val vod = ArrayList<Item>()
        val catScore = HashMap<String, Int>()
        val doneSeries = HashSet<String>()
        /** já assistidos (não voltam como sugestão) */
        val watched = HashSet<String>()
        for (p in history) {
            when (p.kind) {
                ContentKind.MOVIE -> {
                    val m = lib.movie(p.refId) ?: continue
                    if (!okMovie(m)) continue
                    watched += "m:${m.id}"
                    catScore[m.category] = (catScore[m.category] ?: 0) + 2
                    if (p.inProgress) vod += Item(Kind.CONTINUE, m.name, m.poster, m.backdrop, p.fraction, movie = m, updatedAt = p.updatedAt)
                }
                ContentKind.SERIES -> {
                    val s = lib.series(p.refId) ?: continue
                    if (!okSeries(s)) continue
                    watched += "s:${s.id}"
                    catScore[s.category] = (catScore[s.category] ?: 0) + 1
                    // só o episódio mais recente de cada série decide o que mostrar
                    if (!doneSeries.add(s.id)) continue
                    seriesItem(s, p)?.let { vod += it }
                }
                ContentKind.LIVE -> Unit
            }
        }

        // ---- canais que ele assiste (recentes; favoritos depois) ----
        val chans = ArrayList<Item>()
        (input.recents + input.favorites.filter { it !in input.recents }).forEach { url ->
            val c = input.liveByUrl[url] ?: return@forEach
            if (!okChannel(c)) return@forEach
            if (chans.size < MAX_CHANNELS && chans.none { it.channel?.url == c.url }) chans += Item(Kind.CHANNEL, c.name, c.logo, null, channel = c)
        }

        // mistura: alguns "continuar", depois canais, depois o resto (filmes não tomam a fileira toda)
        val hist = vod.take(MAX_HISTORY)
        hist.take(3).forEach { add(it) }
        chans.take(2).forEach { add(it) }
        hist.drop(3).forEach { add(it) }
        chans.drop(2).forEach { add(it) }

        // ---- "Minha lista" ----
        input.myList.forEach { k ->
            when {
                k.startsWith("m:") -> lib.movie(k.substring(2))?.takeIf { okMovie(it) }?.let { m ->
                    add(Item(Kind.MY_LIST, m.name, m.poster, m.backdrop, movie = m, category = m.category))
                }
                k.startsWith("s:") -> lib.series(k.substring(2))?.takeIf { okSeries(it) }?.let { s ->
                    add(Item(Kind.MY_LIST, s.name, s.poster, s.backdrop, series = s, category = s.category))
                }
            }
        }

        // ---- mais da categoria que ele mais assiste ----
        val topCat = catScore.maxByOrNull { it.value }?.key
        if (topCat != null && out.size < MAX) {
            val movies = lib.movies.filter { it.category == topCat && okMovie(it) }
            val series = lib.series.filter { it.category == topCat && okSeries(it) }
            val picks = (newest(movies.map { Item(Kind.PICK, it.name, it.poster, it.backdrop, movie = it, category = topCat, updatedAt = it.added) }) +
                newest(series.map { Item(Kind.PICK, it.name, it.poster, it.backdrop, series = it, category = topCat, updatedAt = it.added) }))
            var n = 0
            for (i in picks) { if (n >= MAX_PICKS || out.size >= MAX) break; if (i.key !in watched && seen.add(i.key)) { out += i; n++ } }
        }

        // ---- nada assistido ainda: o que foi liberado para ele / novidades ----
        if (out.isEmpty()) {
            val movies = newest(lib.movies.filter { okMovie(it) }.map { Item(Kind.NEW, it.name, it.poster, it.backdrop, movie = it, updatedAt = it.added) })
            val series = newest(lib.series.filter { okSeries(it) }.map { Item(Kind.NEW, it.name, it.poster, it.backdrop, series = it, updatedAt = it.added) })
            val chans = input.liveByUrl.values.asSequence().filter { okChannel(it) }.take(4)
                .map { Item(Kind.CHANNEL, it.name, it.logo, null, channel = it) }.toList()
            // intercala filmes, séries e canais
            var i = 0
            while (out.size < MAX_PICKS * 2 && (i < movies.size || i < series.size || i < chans.size)) {
                movies.getOrNull(i)?.takeIf { it.key !in watched }?.let { add(it) }
                series.getOrNull(i)?.takeIf { it.key !in watched }?.let { add(it) }
                chans.getOrNull(i)?.let { add(it) }
                i++
            }
        }
        return out
    }

    /** Mais novos primeiro (data do painel); sem data, os últimos da lista. Só os 12 primeiros. */
    private fun newest(items: List<Item>): List<Item> =
        if (items.any { it.updatedAt > 0 }) items.sortedByDescending { it.updatedAt }.take(12)
        else items.takeLast(12).asReversed()

    /**
     * Série: continuar o episódio pela metade, próximo episódio (terminou um e há outro) ou
     * episódio novo (o painel atualizou a série depois da última vez que ele assistiu).
     */
    internal fun seriesItem(s: SeriesItem, last: Progress): Item? {
        val eps = s.episodes
        val idx = eps.indexOfFirst { it.url == last.url }
        val finished = !last.inProgress && last.fraction >= 0.95f
        if (last.inProgress) {
            return Item(Kind.CONTINUE, s.name, s.poster, s.backdrop, last.fraction, series = s,
                episode = eps.getOrNull(idx), updatedAt = last.updatedAt, lastTitle = last.title)
        }
        // painel Xtream: last_modified da série depois da última vez que assistiu = episódio novo
        if (s.added > 0 && s.added * 1000 > last.updatedAt) {
            val next = if (idx >= 0) eps.getOrNull(idx + 1) else null
            return Item(Kind.NEW_EPISODE, s.name, s.poster, s.backdrop, series = s, episode = next, updatedAt = last.updatedAt, lastTitle = last.title)
        }
        if (idx >= 0 && finished) {
            val next = eps.getOrNull(idx + 1) ?: return null // viu tudo
            return Item(Kind.NEXT_EPISODE, s.name, s.poster, s.backdrop, series = s, episode = next, updatedAt = last.updatedAt)
        }
        if (idx < 0 && finished) {
            // episódios vêm sob demanda (Xtream): oferece seguir a série
            return Item(Kind.NEXT_EPISODE, s.name, s.poster, s.backdrop, series = s, updatedAt = last.updatedAt, lastTitle = last.title)
        }
        return null
    }
}
