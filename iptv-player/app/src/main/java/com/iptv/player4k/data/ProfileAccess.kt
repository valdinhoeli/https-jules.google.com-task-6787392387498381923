package com.iptv.player4k.data

import org.json.JSONArray
import org.json.JSONObject

/**
 * O que um perfil adicionado pode assistir (o perfil Principal vê tudo e não usa isto).
 * O responsável libera pastas inteiras (grupo de canais / categoria de filmes ou séries) ou itens
 * soltos (um canal, um filme, uma série). Perfil novo começa vazio: só aparece o que foi liberado.
 * Pasta liberada inclui o que entrar nela depois. As regras dos pais (idade, adulto, grupos
 * bloqueados, senhas) continuam valendo por cima.
 */
class ProfileAccess(
    val liveGroups: Set<String> = emptySet(),
    /** canais soltos, pelo endereço (url) */
    val liveChannels: Set<String> = emptySet(),
    val movieCategories: Set<String> = emptySet(),
    /** filmes soltos, pelo id do item */
    val movies: Set<String> = emptySet(),
    val seriesCategories: Set<String> = emptySet(),
    /** séries soltas, pelo id do item */
    val series: Set<String> = emptySet(),
) {
    val isEmpty: Boolean
        get() = liveGroups.isEmpty() && liveChannels.isEmpty() && movieCategories.isEmpty() &&
            movies.isEmpty() && seriesCategories.isEmpty() && series.isEmpty()

    fun allowsChannel(ch: Channel): Boolean = ch.group in liveGroups || ch.url in liveChannels
    fun allowsMovie(m: VodItem): Boolean = m.category in movieCategories || m.id in movies
    fun allowsSeries(s: SeriesItem): Boolean = s.category in seriesCategories || s.id in series

    fun filterLive(list: List<Channel>): List<Channel> = list.filter { allowsChannel(it) }

    /** Catálogo só com o que o perfil pode ver (as categorias vazias somem). */
    fun filterLibrary(lib: Library): Library {
        if (lib.isEmpty) return lib
        val movies = lib.movies.filter { allowsMovie(it) }
        val series = lib.series.filter { allowsSeries(it) }
        val movieCats = movies.mapTo(HashSet()) { it.category }
        val seriesCats = series.mapTo(HashSet()) { it.category }
        return Library(
            movies, lib.movieCategories.filter { it in movieCats },
            series, lib.seriesCategories.filter { it in seriesCats },
        )
    }

    /** Identifica a configuração (para refazer as listas quando o responsável muda algo). */
    fun signature(): Int = listOf(liveGroups, liveChannels, movieCategories, movies, seriesCategories, series)
        .fold(17) { acc, s -> 31 * acc + s.hashCode() }

    fun toJson(): String = JSONObject()
        .put("lg", JSONArray(liveGroups.toList())).put("lc", JSONArray(liveChannels.toList()))
        .put("mc", JSONArray(movieCategories.toList())).put("m", JSONArray(movies.toList()))
        .put("sc", JSONArray(seriesCategories.toList())).put("s", JSONArray(series.toList()))
        .toString()

    companion object {
        val EMPTY = ProfileAccess()

        fun fromJson(json: String?): ProfileAccess {
            if (json.isNullOrBlank()) return EMPTY
            return runCatching {
                val o = JSONObject(json)
                fun set(k: String): Set<String> {
                    val a = o.optJSONArray(k) ?: return emptySet()
                    return (0 until a.length()).mapNotNullTo(LinkedHashSet()) { a.optString(it).takeIf { s -> s.isNotEmpty() } }
                }
                ProfileAccess(set("lg"), set("lc"), set("mc"), set("m"), set("sc"), set("s"))
            }.getOrDefault(EMPTY)
        }
    }
}
