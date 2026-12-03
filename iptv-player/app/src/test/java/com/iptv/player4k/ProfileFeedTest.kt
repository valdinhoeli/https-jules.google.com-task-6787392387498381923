package com.iptv.player4k

import com.iptv.player4k.data.Channel
import com.iptv.player4k.data.ContentKind
import com.iptv.player4k.data.Episode
import com.iptv.player4k.data.Library
import com.iptv.player4k.data.ProfileAccess
import com.iptv.player4k.data.ProfileFeed
import com.iptv.player4k.data.ProfileFeed.Kind
import com.iptv.player4k.data.Progress
import com.iptv.player4k.data.SeriesItem
import com.iptv.player4k.data.VodItem
import com.iptv.player4k.security.ParentalRules
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** "O que o perfil assiste" na tela Quem está assistindo?. */
class ProfileFeedTest {
    private val eps = (1..3).map { Episode("e$it", 1, it, "Ep $it", "http://h/dark$it.mp4") }
    private val dark = SeriesItem("s1", "Dark", "p-dark", "Suspense", backdrop = "b-dark", episodes = eps)
    private val bluey = SeriesItem("s2", "Bluey", "p-bluey", "Desenhos", episodes = listOf(Episode("b1", 1, 1, "Ep 1", "http://h/b1.mp4")))
    private val moana = VodItem("m1", "Moana", "http://h/moana.mp4", "p-moana", "Animação")
    private val toy = VodItem("m2", "Toy Story", "http://h/toy.mp4", "p-toy", "Animação")
    private val adult = VodItem("m3", "Filme XXX", "http://h/x.mp4", "p-x", "Adultos")
    private val terror = VodItem("m4", "O Exorcista", "http://h/ex.mp4", "p-ex", "Terror", age = 16)
    private val lib = Library(listOf(moana, toy, adult, terror), listOf("Animação", "Adultos", "Terror"),
        listOf(dark, bluey), listOf("Suspense", "Desenhos"))
    private val gloob = Channel("Gloob", "http://h/gloob.ts", "l-gloob", "Infantil")
    private val hot = Channel("Canal Hot", "http://h/hot.ts", group = "Adultos")
    private val live = listOf(gloob, hot).associateBy { it.url }

    private fun prog(url: String, kind: ContentKind, ref: String, pos: Long, dur: Long, t: Long, title: String = "") =
        Progress(url, pos, dur, t, kind, ref, title)

    private fun build(
        progress: List<Progress> = emptyList(), recents: List<String> = emptyList(),
        access: ProfileAccess? = null, rules: ParentalRules = ParentalRules.OPEN, myList: Set<String> = emptySet(),
        publicMaxAge: Int = 17,
    ) = ProfileFeed.build(ProfileFeed.Input(progress.associateBy { it.url }, recents, emptySet(), myList, lib, live, access, rules, publicMaxAge))

    @Test
    fun continuarFilmeEProximoEpisodio() {
        val items = build(listOf(
            prog(moana.url, ContentKind.MOVIE, "m1", 600_000, 6_000_000, 2_000),
            // terminou o episódio 1 de Dark: oferece o 2
            prog(eps[0].url, ContentKind.SERIES, "s1", 2_900_000, 3_000_000, 3_000),
        ))
        assertEquals(Kind.NEXT_EPISODE, items[0].kind)
        assertEquals("e2", items[0].episode?.id)
        assertEquals("b-dark", items[0].wideImage)
        assertEquals(Kind.CONTINUE, items[1].kind)
        assertEquals(0.1f, items[1].progress!!, 0.001f)
    }

    @Test
    fun episodioPelaMetadeContinuaNoMesmo() {
        val items = build(listOf(prog(eps[1].url, ContentKind.SERIES, "s1", 900_000, 3_000_000, 5, "Dark · T1:E2")))
        assertEquals(Kind.CONTINUE, items[0].kind)
        assertEquals("e2", items[0].episode?.id)
        assertEquals("Dark · T1:E2", items[0].lastTitle)
    }

    @Test
    fun viuTodosOsEpisodiosNaoMostraASerie() {
        val items = build(listOf(prog(eps[2].url, ContentKind.SERIES, "s1", 2_990_000, 3_000_000, 5)))
        assertTrue(items.none { it.series?.id == "s1" && it.kind != Kind.PICK })
    }

    @Test
    fun episodioNovoPeloPainel() {
        // painel atualizou a série (last_modified) depois que ele terminou o último episódio
        val s = SeriesItem("x1", "Série X", null, "Drama", added = 10_000)
        val l = Library(emptyList(), emptyList(), listOf(s), listOf("Drama"))
        val p = prog("http://h/x-ep9.mp4", ContentKind.SERIES, "x1", 2_990_000, 3_000_000, 5_000_000)
        val items = ProfileFeed.build(ProfileFeed.Input(mapOf(p.url to p), emptyList(), emptySet(), emptySet(), l, emptyMap(), null, ParentalRules.OPEN))
        assertEquals(Kind.NEW_EPISODE, items.single().kind)
        // atualizada antes de ele assistir: segue a série (episódios vêm sob demanda)
        val old = SeriesItem("x1", "Série X", null, "Drama", added = 1_000)
        val l2 = Library(emptyList(), emptyList(), listOf(old), listOf("Drama"))
        val again = ProfileFeed.build(ProfileFeed.Input(mapOf(p.url to p), emptyList(), emptySet(), emptySet(), l2, emptyMap(), null, ParentalRules.OPEN))
        assertEquals(Kind.NEXT_EPISODE, again.single().kind)
        assertNull(again.single().episode)
    }

    @Test
    fun canaisRecentesECategoriaPreferida() {
        val items = build(
            progress = listOf(prog(moana.url, ContentKind.MOVIE, "m1", 6_000_000, 6_000_000, 2)),
            recents = listOf(gloob.url),
        )
        val ch = items.first { it.kind == Kind.CHANNEL }
        assertEquals("Gloob", ch.title)
        // viu um filme de Animação: sugere outro da mesma categoria que ainda não viu
        val pick = items.first { it.kind == Kind.PICK }
        assertEquals("Animação", pick.category)
        assertTrue(items.none { it.kind == Kind.CONTINUE }) // terminou Moana: não é "continuar"
    }

    @Test
    fun nuncaMostraConteudoAdulto() {
        val items = build(
            progress = listOf(prog(adult.url, ContentKind.MOVIE, "m3", 600_000, 6_000_000, 2)),
            recents = listOf(hot.url),
            myList = setOf("m:m3"),
        )
        assertTrue(items.none { it.movie?.id == "m3" || it.channel?.url == hot.url })
    }

    @Test
    fun soOQueOPerfilPodeVer() {
        val access = ProfileAccess(liveGroups = setOf("Infantil"), seriesCategories = setOf("Desenhos"))
        val items = build(
            progress = listOf(
                prog(moana.url, ContentKind.MOVIE, "m1", 600_000, 6_000_000, 3),       // não liberado
                prog("http://h/b1.mp4", ContentKind.SERIES, "s2", 100_000, 600_000, 2), // liberado
            ),
            recents = listOf(gloob.url), access = access,
        )
        assertEquals(listOf("Bluey", "Gloob"), items.map { it.title })
    }

    @Test
    fun regrasDosPaisEIdadeDaTelaPublica() {
        val p = prog(terror.url, ContentKind.MOVIE, "m4", 600_000, 6_000_000, 2)
        assertTrue(build(listOf(p)).any { it.movie?.id == "m4" })
        // perfil com limite de 12 anos
        assertFalse(build(listOf(p), rules = ParentalRules(true, 12, true, emptySet())).any { it.movie?.id == "m4" })
        // app aberto num perfil KIDS: a tela pública só mostra até 10 anos
        assertFalse(build(listOf(p), publicMaxAge = 10).any { it.movie?.id == "m4" })
    }

    @Test
    fun semHistoricoMostraOQueFoiLiberado() {
        val access = ProfileAccess(liveGroups = setOf("Infantil"), movieCategories = setOf("Animação"))
        val items = build(access = access)
        assertTrue(items.isNotEmpty())
        assertTrue(items.all { it.kind == Kind.NEW || it.kind == Kind.CHANNEL })
        assertTrue(items.all { it.movie?.category == "Animação" || it.channel?.group == "Infantil" })
        // nada liberado: nada aparece
        assertTrue(build(access = ProfileAccess.EMPTY).isEmpty())
    }

    @Test
    fun misturaContinuarECanais() {
        val ch = (1..6).map { Channel("Canal $it", "http://h/c$it.ts", group = "Abertos") }
        val films = (1..10).map { VodItem("v$it", "Filme $it", "http://h/v$it.mp4", null, "Ação") }
        val l = Library(films, listOf("Ação"), emptyList(), emptyList())
        val progress = films.take(5).mapIndexed { i, m -> prog(m.url, ContentKind.MOVIE, m.id, 600_000, 6_000_000, i.toLong()) }
        val items = ProfileFeed.build(ProfileFeed.Input(progress.associateBy { it.url }, ch.map { it.url }, emptySet(), emptySet(), l,
            ch.associateBy { it.url }, null, ParentalRules.OPEN))
        assertEquals(listOf(Kind.CONTINUE, Kind.CONTINUE, Kind.CONTINUE, Kind.CHANNEL, Kind.CHANNEL, Kind.CONTINUE, Kind.CONTINUE,
            Kind.CHANNEL, Kind.CHANNEL), items.take(9).map { it.kind })
        // depois: mais filmes de Ação que ele ainda não viu
        assertTrue(items.drop(9).all { it.kind == Kind.PICK && it.movie!!.id.removePrefix("v").toInt() > 5 })
        assertTrue(items.size <= ProfileFeed.MAX)
    }

    @Test
    fun limiteDeItens() {
        val many = (1..40).map { VodItem("v$it", "Filme $it", "http://h/v$it.mp4", null, "Ação") }
        val l = Library(many, listOf("Ação"), emptyList(), emptyList())
        val progress = many.mapIndexed { i, m -> prog(m.url, ContentKind.MOVIE, m.id, 600_000, 6_000_000, i.toLong()) }
        val items = ProfileFeed.build(ProfileFeed.Input(progress.associateBy { it.url }, emptyList(), emptySet(), emptySet(), l, emptyMap(), null, ParentalRules.OPEN))
        // "continuar" não toma a fileira toda (sobra lugar para canais e sugestões) e nada assistido volta como sugestão
        assertEquals(7, items.size)
        assertTrue(items.all { it.kind == Kind.CONTINUE })
        assertEquals("Filme 40", items.first().title) // mais recente primeiro
    }
}
