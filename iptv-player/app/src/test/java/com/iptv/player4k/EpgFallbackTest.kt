package com.iptv.player4k

import com.iptv.player4k.data.Channel
import com.iptv.player4k.epg.EpgData
import com.iptv.player4k.epg.XmltvParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.kxml2.io.KXmlParser

/** Guia automático: fontes públicas completam só os canais que o guia da lista não cobre. */
class EpgFallbackTest {
    private fun parse(xml: String, ids: Set<String>, names: Set<String>, into: XmltvParser.Builder) {
        val xpp = KXmlParser()
        xpp.setInput(xml.reader())
        XmltvParser.parse(xpp, ids, names, 0, Long.MAX_VALUE, into)
    }

    private fun prog(ch: String, title: String) =
        """<programme start="20261205120000 +0000" stop="20261205130000 +0000" channel="$ch"><title>$title</title></programme>"""

    @Test
    fun cidadeNaFrenteDoNome() {
        assertEquals("amc", EpgData.nameKey("São Paulo/SP  AMC"))
        assertEquals("amc", EpgData.nameKey("São.Paulo/SP..AMC.br"))
        assertEquals("globo", EpgData.nameKey("Rio de Janeiro/RJ Globo HD"))
        // nomes normais não mudam
        assertEquals("globosp", EpgData.nameKey("BR: Globo SP FHD"))
        assertEquals("acdc", EpgData.nameKey("AC/DC"))
    }

    @Test
    fun reservaSoParaQuemNaoTemGuia() {
        val globo = Channel("Globo SP", "u1", tvgId = "globo.br")
        val amc = Channel("AMC HD", "u2")
        val semGuia = Channel("Canal Inventado", "u3")
        val names = listOf(globo, amc, semGuia).map { EpgData.nameKey(it.name) }.toSet()

        val primary = XmltvParser.Builder()
        parse("""<tv><channel id="globo.br"><display-name>Globo SP</display-name></channel>
            <channel id="amc.br"><display-name>AMC</display-name><icon src="http://logo/amc.png"/></channel>
            ${prog("globo.br", "Jornal da Lista")}</tv>""", setOf("globo.br"), names, primary)

        val fb = XmltvParser.Builder()
        parse("""<tv><channel id="São.Paulo/SP..AMC.br"><display-name>São Paulo/SP  AMC</display-name></channel>
            <channel id="globo.pub"><display-name>Globo SP</display-name></channel>
            ${prog("São.Paulo/SP..AMC.br", "Filme da Reserva")}${prog("globo.pub", "Jornal Público")}</tv>""",
            emptySet(), setOf(EpgData.nameKey(amc.name)), fb)

        primary.mergeFallback(fb)
        val epg = primary.build(0)
        // guia da lista continua valendo para quem já tinha
        assertEquals("Jornal da Lista", epg.programmes(globo).single().title)
        // canal só com logo na lista ganha a programação da reserva e mantém o logo
        assertEquals("Filme da Reserva", epg.programmes(amc).single().title)
        assertEquals("http://logo/amc.png", epg.logo(amc))
        assertTrue(epg.programmes(semGuia).isEmpty())
    }

    @Test
    fun fonteComBlocoDe24hPerdeParaFonteDetalhada() {
        val sbt = Channel("SBT HD", "u1")
        val names = setOf(EpgData.nameKey(sbt.name))
        val ruim = XmltvParser.Builder()
        parse("""<tv><channel id="SBT HD.br"><display-name>SBT HD.br</display-name></channel>
            <programme start="20261205021500 +0000" stop="20261206021500 +0000" channel="SBT HD.br"><title>Bloco</title></programme></tv>""",
            emptySet(), names, ruim)
        val boa = XmltvParser.Builder()
        val progs = (0 until 6).joinToString("") { h ->
            """<programme start="2026120510${h}000 +0000" stop="2026120510${h + 1}000 +0000" channel="SBT.br"><title>P$h</title></programme>"""
        }
        parse("""<tv><channel id="SBT.br"><display-name>SBT.br</display-name></channel>$progs</tv>""", emptySet(), names, boa)
        val b = XmltvParser.Builder()
        b.mergeFallback(ruim, "~0:")
        b.mergeFallback(boa, "~1:")
        assertEquals(6, b.build(0).programmes(sbt).size)
    }
}
