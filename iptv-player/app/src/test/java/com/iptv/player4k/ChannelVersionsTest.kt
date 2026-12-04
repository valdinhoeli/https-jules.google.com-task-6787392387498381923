package com.iptv.player4k

import com.iptv.player4k.data.Channel
import com.iptv.player4k.data.ChannelVersions
import com.iptv.player4k.data.ContentKind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mesmo canal em SD/HD/FHD/4K: o player toca a melhor versão que o aparelho aguenta. */
class ChannelVersionsTest {
    private fun ch(name: String, n: Int = name.hashCode(), kind: ContentKind = ContentKind.LIVE) =
        Channel(name, "http://srv.tv/live/u/p/$n.ts", group = "G", kind = kind)

    private val sd = ch("Globo SP SD", 1)
    private val hd = ch("BR: Globo SP HD", 2)
    private val fhd = ch("Globo SP FHD [H265]", 3)
    private val uhd = ch("GLOBO SP 4K", 4)
    private val plain = ch("Globo SP", 5)
    private val rj = ch("Globo RJ FHD", 6)
    private val plus1 = ch("Globo SP +1 FHD", 7)
    private val all = listOf(sd, hd, fhd, uhd, plain, rj, plus1, ch("ESPN HD", 8), ch("ESPN 2 FHD", 9))

    @Test
    fun mesmoCanalEmQualidadesDiferentes() {
        assertEquals(ChannelVersions.key(sd.name), ChannelVersions.key(fhd.name))
        assertEquals(ChannelVersions.key(sd.name), ChannelVersions.key(uhd.name))
        assertEquals(ChannelVersions.key(sd.name), ChannelVersions.key(plain.name))
        // outra praça, horário atrasado e outro número não são a mesma coisa
        assertTrue(ChannelVersions.key(sd.name) != ChannelVersions.key(rj.name))
        assertTrue(ChannelVersions.key(sd.name) != ChannelVersions.key(plus1.name))
        assertTrue(ChannelVersions.key("ESPN HD") != ChannelVersions.key("ESPN 2 FHD"))
    }

    @Test
    fun escolheAMelhorQueOAparelhoAguenta() {
        val idx = ChannelVersions.indexOf(all)
        // aparelho/tela Full HD: FHD é a melhor (4K fica de fora)
        assertEquals(listOf(fhd, hd, plain), ChannelVersions.betterThan(sd, idx, uhdOk = false))
        // TV 4K: 4K primeiro
        assertEquals(uhd, ChannelVersions.betterThan(sd, idx, uhdOk = true).first())
        // já está na melhor
        assertTrue(ChannelVersions.betterThan(fhd, idx, uhdOk = false).isEmpty())
        // versão que falhou é pulada
        assertEquals(hd, ChannelVersions.betterThan(sd, idx, uhdOk = false, failed = setOf(fhd.url)).first())
        // escolheu 4K: só troca se o aparelho não decodifica 4K
        assertTrue(ChannelVersions.betterThan(uhd, idx, uhdOk = false, keepUhd = true).isEmpty())
        assertEquals(fhd, ChannelVersions.betterThan(uhd, idx, uhdOk = false, keepUhd = false).first())
        // canal sem outras versões
        assertTrue(ChannelVersions.betterThan(rj, idx, uhdOk = false).isEmpty())
        assertEquals(listOf(rj), ChannelVersions.versionsOf(rj, idx, uhdOk = false))
        // a lista de versões vem da melhor para a pior
        assertEquals(listOf(fhd, hd, sd, plain).map { it.url }.toSet(),
            ChannelVersions.versionsOf(sd, idx, uhdOk = false).filter { it != uhd }.map { it.url }.toSet())
        assertEquals(uhd, ChannelVersions.versionsOf(sd, idx, uhdOk = false).last())
    }

    @Test
    fun h265SoQuandoOAparelhoMostra() {
        val hd = ch("ESPN HD", 30)
        val f265 = ch("ESPN FHD H265", 31)
        val f264 = ch("ESPN FHD", 32)
        val idx = ChannelVersions.indexOf(listOf(hd, f265, f264))
        assertTrue(ChannelVersions.isHevc("BR: ESPN FHD [H265]") && ChannelVersions.isHevc("ESPN HEVC"))
        // mesma qualidade: a H.264 vem primeiro
        assertEquals(f264, ChannelVersions.betterThan(hd, idx, uhdOk = false).first())
        // sem decodificador H.265: a versão H.265 nunca é escolhida sozinha
        assertEquals(listOf(f264), ChannelVersions.betterThan(hd, idx, uhdOk = false, failed = emptySet(), hevcOk = false))
        assertTrue(ChannelVersions.betterThan(hd, idx, uhdOk = false, failed = setOf(f264.url), hevcOk = false).isEmpty())
    }

    @Test
    fun soCanaisAoVivo() {
        val movie = ch("Globo SP FHD", 20, ContentKind.MOVIE)
        val yt = Channel("Globo SP 4K", "https://www.youtube.com/channel/UCvdwhh_fDyWccR42-rReZLw/live")
        val idx = ChannelVersions.indexOf(listOf(sd, movie, yt))
        assertTrue(ChannelVersions.betterThan(sd, idx, uhdOk = true).isEmpty())
        // mesma lista: índice reaproveitado
        val list = listOf(sd, hd)
        assertTrue(ChannelVersions.indexOf(list) === ChannelVersions.indexOf(list))
        assertTrue(ChannelVersions.readyIndex(list) != null)
    }
}
