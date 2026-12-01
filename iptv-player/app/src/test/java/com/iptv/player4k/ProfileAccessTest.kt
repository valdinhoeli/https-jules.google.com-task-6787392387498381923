package com.iptv.player4k

import com.iptv.player4k.data.Channel
import com.iptv.player4k.data.Library
import com.iptv.player4k.data.ProfileAccess
import com.iptv.player4k.data.SeriesItem
import com.iptv.player4k.data.VodItem
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Conteúdo liberado por perfil: perfil novo vazio, pasta inteira ou item solto. */
class ProfileAccessTest {
    private val gloob = Channel("Gloob", "http://h/1.ts", group = "Infantil")
    private val dk = Channel("Discovery Kids", "http://h/2.ts", group = "Infantil")
    private val desenho24 = Channel("Desenho 24 Horas", "http://h/3.ts", group = "Canais 24h")
    private val globo = Channel("Globo", "http://h/4.ts", group = "Abertos")
    private val hot = Channel("Canal Hot", "http://h/5.ts", group = "Adultos")
    private val live = listOf(gloob, dk, desenho24, globo, hot)

    private val moana = VodItem("m1", "Moana", "u1", null, "Animação")
    private val toy = VodItem("m2", "Toy Story", "u2", null, "Animação")
    private val terror = VodItem("m3", "O Exorcista", "u3", null, "Terror")
    private val bluey = SeriesItem("s1", "Bluey", null, "Desenhos")
    private val dark = SeriesItem("s2", "Dark", null, "Suspense")
    private val lib = Library(listOf(moana, toy, terror), listOf("Animação", "Terror"), listOf(bluey, dark), listOf("Desenhos", "Suspense"))

    @Test
    fun perfilNovoComecaVazio() {
        val a = ProfileAccess.EMPTY
        assertTrue(a.isEmpty)
        assertTrue(a.filterLive(live).isEmpty())
        val l = a.filterLibrary(lib)
        assertTrue(l.movies.isEmpty() && l.series.isEmpty())
        assertTrue(l.movieCategories.isEmpty() && l.seriesCategories.isEmpty())
    }

    @Test
    fun pastaInteiraDeCanais() {
        val a = ProfileAccess(liveGroups = setOf("Infantil"))
        assertEquals(listOf("Gloob", "Discovery Kids"), a.filterLive(live).map { it.name })
        // canal que entrar depois na pasta liberada também aparece
        assertTrue(a.allowsChannel(Channel("Cartoon", "http://h/9.ts", group = "Infantil")))
    }

    @Test
    fun canaisSoltosDeOutraPasta() {
        // ex.: KIDS com Gloob (da pasta Infantil) e "Desenho 24 Horas" (de uma pasta 24h)
        val a = ProfileAccess(liveChannels = setOf(gloob.url, desenho24.url))
        assertEquals(listOf("Gloob", "Desenho 24 Horas"), a.filterLive(live).map { it.name })
        assertFalse(a.allowsChannel(dk))
        assertFalse(a.allowsChannel(hot))
    }

    @Test
    fun filmesESeriesPorPastaOuTitulo() {
        val a = ProfileAccess(movies = setOf("m1"), seriesCategories = setOf("Desenhos"))
        val l = a.filterLibrary(lib)
        assertEquals(listOf("Moana"), l.movies.map { it.name })
        assertEquals(listOf("Animação"), l.movieCategories)          // categoria vazia some
        assertEquals(listOf("Bluey"), l.series.map { it.name })
        assertEquals(listOf("Desenhos"), l.seriesCategories)
        assertFalse(a.allowsMovie(terror))
        assertFalse(a.allowsSeries(dark))
        val b = ProfileAccess(movieCategories = setOf("Animação"))
        assertEquals(listOf("Moana", "Toy Story"), b.filterLibrary(lib).movies.map { it.name })
    }

    @Test
    fun salvarELerDeVolta() {
        val a = ProfileAccess(setOf("Infantil"), setOf(desenho24.url), setOf("Animação"), setOf("m3"), setOf("Desenhos"), setOf("s2"))
        val b = ProfileAccess.fromJson(a.toJson())
        assertEquals(a.toJson(), b.toJson())
        assertEquals(a.signature(), b.signature())
        assertEquals(a.filterLive(live).map { it.url }, b.filterLive(live).map { it.url })
    }

    @Test
    fun dadoCorrompidoViraVazioSemTravar() {
        listOf(null, "", "{", "[]", "lixo", """{"lg":"não é lista"}""", """{"lg":[1,2,null]}""").forEach {
            val a = ProfileAccess.fromJson(it)
            assertTrue("entrada '$it' liberou conteúdo indevido", a.filterLive(live).isEmpty() || it?.contains("1") == true)
        }
        assertTrue(ProfileAccess.fromJson("{").isEmpty)
    }

    @Test
    fun assinaturaMudaQuandoOResponsavelMuda() {
        val a = ProfileAccess(liveGroups = setOf("Infantil"))
        val b = ProfileAccess(liveGroups = setOf("Infantil"), movies = setOf("m1"))
        assertNotEquals(a.signature(), b.signature())
        assertEquals(a.signature(), ProfileAccess(liveGroups = setOf("Infantil")).signature())
    }

    @Test
    fun listaGrandeFiltraRapido() {
        val big = (1..100_000).map { Channel("C$it", "http://h/$it.ts", group = "G${it % 500}") }
        val a = ProfileAccess(liveGroups = (0 until 50).map { "G$it" }.toSet(), liveChannels = setOf("http://h/77777.ts"))
        val t0 = System.currentTimeMillis()
        val f = a.filterLive(big)
        val ms = System.currentTimeMillis() - t0
        assertEquals(10_001, f.size)
        assertTrue("filtrar 100 mil canais levou $ms ms", ms < 1_500)
    }
}
