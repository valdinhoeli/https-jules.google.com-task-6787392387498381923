package com.iptv.player4k

import com.iptv.player4k.data.AccountInfo
import com.iptv.player4k.data.LibraryBuilder
import com.iptv.player4k.data.M3uParser
import com.iptv.player4k.data.Playlist
import com.iptv.player4k.data.PlaylistType
import com.iptv.player4k.data.Profile
import com.iptv.player4k.data.XtreamApi
import com.iptv.player4k.epg.EpgData
import com.iptv.player4k.epg.XmltvParser
import com.iptv.player4k.player.StreamFactory
import com.iptv.player4k.security.AgeRating
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.kxml2.io.KXmlParser

/**
 * Dados ruins vindos de fora (listas, painéis, guias, preferências corrompidas) não podem
 * derrubar o app: cada parser tem que devolver algo vazio/parcial em vez de lançar exceção.
 */
class RobustnessTest {

    private fun m3u(s: String) = M3uParser.parse(s.reader().buffered())

    @Test
    fun brokenM3uDoesNotCrash() {
        val samples = listOf(
            "", "\n\n\n", "#EXTM3U", "lixo total sem nada", "<html><body>404 Not Found</body></html>",
            "#EXTINF:-1,\n", "#EXTINF:\nhttp://x/1.ts", "#EXTINF:-1 group-title=\"Sem fim,Canal\nhttp://x/2.ts",
            "#EXTINF:-1 tvg-logo=\"\" group-title=\"\",\nhttp://x/3.ts",
            "#EXTINF:-1,Canal\n   \n#EXTVLCOPT:http-user-agent=\n#EXTHTTP:{nao e json\nhttp://x/4.ts|User-Agent=",
            "#EXTINF:-1,Canal ☺ \u0000 ￿\nhttp://x/5.ts", "﻿#EXTM3U\n#EXTINF:-1,BOM\nhttp://x/6.ts",
            "#EXTINF:-1,Só título\n#EXTINF:-1,Outro\nhttp://x/7.ts\nhttp://x/8.ts",
            "#EXTINF:-1 " + "a=\"b\" ".repeat(5000) + ",Longo\nhttp://x/9.ts",
        )
        samples.forEach { s -> m3u(s) } // não pode lançar
        assertEquals(1, m3u("﻿#EXTM3U\n#EXTINF:-1,BOM\nhttp://x/6.ts").channels.size)
        assertTrue(m3u("<html><body>404 Not Found</body></html>").channels.isEmpty())
        // lista grande com linhas estranhas no meio continua lendo o resto
        val big = buildString {
            append("#EXTM3U\n")
            repeat(2000) { i -> append(if (i % 50 == 0) "#EXTINF:-1 lixo\"\n" else "#EXTINF:-1 group-title=\"G${i % 7}\",C$i\nhttp://h/$i.ts\n") }
        }
        assertTrue(m3u(big).channels.size >= 1900)
    }

    @Test
    fun oddXtreamJsonDoesNotCrash() {
        val api = XtreamApi(Playlist("1", "x", PlaylistType.XTREAM, server = "http://s", username = "u", password = "p"))
        val weird = listOf(
            "", "null", "[]", "{}", "\"texto\"", "123", "[1,2,3]", "[null,{}]", "{\"a\":[]}", "<html>erro</html>", "[{",
            """[{"stream_id":null,"name":null}]""",
            """[{"stream_id":{"x":1},"name":["a"],"rating":true,"added":"ontem","category_id":5.5,"age":{}}]""",
            """{"1":{"stream_id":"9","name":"Obj em vez de lista"}}""",
        )
        weird.forEach { s ->
            runCatching { XtreamApi.parseCategories(s.reader()) }.exceptionOrNull()?.let { throw AssertionError("categorias: '$s' -> $it", it) }
            runCatching { XtreamApi.parseVodStreams(s.reader(), emptyMap(), api) }.exceptionOrNull()?.let { throw AssertionError("filmes: $s", it) }
            runCatching { XtreamApi.parseSeries(s.reader(), emptyMap()) }.exceptionOrNull()?.let { throw AssertionError("séries: $s", it) }
            runCatching { XtreamApi.parseVodInfo(s) }.exceptionOrNull()?.let { throw AssertionError("vod_info: $s", it) }
            runCatching { XtreamApi.parseSeriesInfo(s, api) }.exceptionOrNull()?.let { throw AssertionError("series_info: $s", it) }
            runCatching { AccountInfo.parseXtream(s) }.exceptionOrNull()?.let { throw AssertionError("conta: $s", it) }
        }
        assertNull(AccountInfo.parseXtream("<html>"))
    }

    @Test
    fun brokenXmltvDoesNotCrash() {
        val samples = listOf(
            "", "<tv>", "<tv><programme></programme></tv>", "<tv><programme start=\"abc\" stop=\"\" channel=\"x\"><title/></programme></tv>",
            "<tv><channel id=\"x\"><display-name/></channel><programme start=\"20261125\" channel=\"x\"><title>ok</title></programme>",
            "isso não é xml", "<tv><programme start=\"20261125120000 +0000\" stop=\"20261125110000 +0000\" channel=\"x\"><title>fim antes do início</title></programme></tv>",
        )
        samples.forEach { s ->
            val xpp = KXmlParser()
            xpp.setInput(s.reader())
            val b = XmltvParser.Builder()
            // XML quebrado pode lançar exceção do parser (o app trata); o importante é não travar nem corromper o que já foi lido
            runCatching { XmltvParser.parse(xpp, setOf("x"), setOf(EpgData.nameKey("x")), 0, Long.MAX_VALUE, b) }
            b.build(0)
        }
        // horário inválido = -1 (o programa é descartado)
        assertTrue(XmltvParser.parseTime("lixo") < 0)
        assertTrue(XmltvParser.parseTime(null) < 0)
    }

    @Test
    fun oddValuesDoNotCrash() {
        listOf(null, "", "   ", "abc", "999", "-5", "18+", "PG-13", "+", "[]", "1".repeat(50)).forEach { AgeRating.parse(it); AgeRating.fromTitle(it) }
        assertNull(AgeRating.parse("abc"))
        // preferências de perfis corrompidas: volta lista vazia (o Principal é recriado)
        listOf(null, "", "lixo", "{}", "[1,2]", "[{\"id\":5}]").forEach { Profile.listFromJson(it) }
        assertTrue(Profile.listFromJson("lixo").isEmpty())
        listOf("", "x", "S", "S01E", "1x", "Temporada", "Episódio", "S99E9999 ".repeat(100)).forEach { LibraryBuilder.parseEpisode(it) }
        listOf("", " ", "http://", "rtsp://", "x.m3u8?", "?", "http://h/a.MPD", "http://h/a.ism/manifest").forEach { StreamFactory.candidatesFor(it) }
        assertTrue(LibraryBuilder.fromChannels(emptyList()).movies.isEmpty())
    }
}
