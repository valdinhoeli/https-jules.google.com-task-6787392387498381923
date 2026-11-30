package com.iptv.player4k.qa

import com.iptv.player4k.data.Channel
import com.iptv.player4k.data.ContentKind
import com.iptv.player4k.data.LibraryBuilder
import com.iptv.player4k.data.M3uParser
import com.iptv.player4k.data.XtreamApi
import com.iptv.player4k.data.XtreamCreds
import com.iptv.player4k.epg.EpgData
import com.iptv.player4k.epg.Programme
import com.iptv.player4k.epg.SportsEvents
import com.iptv.player4k.epg.XmltvParser
import com.iptv.player4k.security.AgeRating
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.kxml2.io.KXmlParser
import java.time.OffsetDateTime
import java.time.ZoneOffset

/**
 * QA "Marcos" — formatos de lista do mundo real: M3U, classificação canal/filme/série,
 * Xtream, XMLTV, eventos esportivos e classificação etária.
 * Testes que falham aqui apontam defeitos reais do app (ver qa/relatorios/marcos-listas.md).
 */
class MarcosListasTest {

    // ------------------------------------------------------------------ ajudantes

    private fun m3u(s: String) = M3uParser.parse(s.reader().buffered(), "Sem grupo").channels
    private fun k(url: String, group: String, name: String) = M3uParser.classify(url, group, name)

    private class Row(val url: String, val group: String, val name: String, val expected: ContentKind)

    private fun checkMatrix(rows: List<Row>) {
        val bad = rows.mapNotNull { r ->
            val got = k(r.url, r.group, r.name)
            if (got != r.expected) "  [${r.url} | ${r.group} | ${r.name}] esperado=${r.expected} obtido=$got" else null
        }
        if (bad.isNotEmpty()) fail("${bad.size}/${rows.size} classificações erradas:\n" + bad.joinToString("\n"))
    }

    private val api = XtreamApi(XtreamCreds("http://srv.tv:8080", "u", "p"))

    private fun utc(y: Int, mo: Int, d: Int, h: Int, mi: Int, off: String = "Z") =
        OffsetDateTime.of(y, mo, d, h, mi, 0, 0, ZoneOffset.of(off)).toInstant().toEpochMilli()

    private fun xmltv(xml: String, ids: Set<String>, names: Set<String> = emptySet(), from: Long = 0, to: Long = Long.MAX_VALUE): EpgData {
        val xpp = KXmlParser().apply { setInput(xml.reader()) } // mesmo parser (não "relaxed") do Android
        val b = XmltvParser.Builder()
        XmltvParser.parse(xpp, ids, names, from, to, b)
        return b.build(0)
    }

    // ================================================================== 1. M3U

    @Test
    fun m3u01_bomCrlfBlankLinesAndNoHeader() {
        val bom = "﻿#EXTM3U\r\n\r\n#EXTINF:-1 tvg-id=\"globo.br\" group-title=\"Abertos\",Globo SP\r\n\r\nhttp://h/live/u/p/1.ts\r\n\r\n"
        val a = m3u(bom)
        assertEquals(1, a.size)
        assertEquals("Globo SP", a[0].name)
        assertEquals("Abertos", a[0].group)
        assertEquals("globo.br", a[0].tvgId)
        // sem #EXTM3U e com BOM direto no #EXTINF
        val b = m3u("﻿#EXTINF:-1 group-title=\"Abertos\",SBT\nhttp://h/live/u/p/2.ts\n")
        assertEquals(listOf("SBT"), b.map { it.name })
        assertEquals("Abertos", b[0].group)
        // só "\r" (fim de linha antigo do Mac)
        val c = m3u("#EXTM3U\r#EXTINF:-1,Band\rhttp://h/live/u/p/3.ts\r")
        assertEquals(listOf("Band"), c.map { it.name })
    }

    @Test
    fun m3u02_commaInsideQuotedAttributeAndInTitle() {
        val l = m3u(
            """
            #EXTM3U
            #EXTINF:-1 tvg-name="Notícias, Brasil" group-title="Notícias, Brasil",CNN Brasil, HD
            http://h/live/u/p/1.ts
            #EXTINF:-1 group-title="Filmes",Filme, O Retorno (2020)
            http://h/movie/u/p/2.mp4
            """.trimIndent()
        )
        assertEquals("CNN Brasil, HD", l[0].name)
        assertEquals("Notícias, Brasil", l[0].group)
        assertEquals("Filme, O Retorno (2020)", l[1].name)
    }

    @Test
    fun m3u03_singleQuotedAttributes() {
        // painéis/listas antigas usam aspas simples
        val l = m3u(
            """
            #EXTM3U
            #EXTINF:-1 tvg-id='globo.br' tvg-logo='http://logo/globo.png' group-title='Abertos, Brasil',Globo SP
            http://h/live/u/p/1.ts
            """.trimIndent()
        )
        assertEquals(1, l.size)
        assertEquals("Globo SP", l[0].name)
        assertEquals("Abertos, Brasil", l[0].group)
        assertEquals("globo.br", l[0].tvgId)
        assertEquals("http://logo/globo.png", l[0].logo)
    }

    @Test
    fun m3u04_unquotedAttributes() {
        val l = m3u(
            """
            #EXTM3U
            #EXTINF:-1 tvg-id=sbt.br group-title=Abertos tvg-logo=http://logo/sbt.png,SBT
            http://h/live/u/p/2.ts
            """.trimIndent()
        )
        assertEquals("SBT", l[0].name)
        assertEquals("Abertos", l[0].group)
        assertEquals("sbt.br", l[0].tvgId)
    }

    @Test
    fun m3u05_emptyAttributesFallBack() {
        val l = m3u(
            """
            #EXTM3U
            #EXTINF:-1 tvg-id="" tvg-name="" tvg-logo="" group-title="",
            http://h/live/u/p/canal77.ts
            #EXTINF:-1 tvg-name="Record HD" group-title="  ",
            #EXTGRP:Abertos
            http://h/live/u/p/2.ts
            #EXTINF:-1 tvg-logo="   " group-title="Abertos",
            http://h/live/u/p/3.m3u8?token=abc
            """.trimIndent()
        )
        assertEquals(3, l.size)
        assertEquals("canal77.ts", l[0].name)
        assertEquals("Sem grupo", l[0].group)
        assertNull(l[0].tvgId); assertNull(l[0].logo); assertNull(l[0].tvgName)
        assertEquals("Record HD", l[1].name)
        assertEquals("Abertos", l[1].group)
        assertEquals("3.m3u8", l[2].name)
        assertNull(l[2].logo)
    }

    @Test
    fun m3u06_extgrpExtvlcoptCatchupAndHeadersDoNotLeak() {
        val l = m3u(
            """
            #EXTM3U url-tvg="http://epg.a/guia.xml.gz,http://epg.b/guia.xml" x-tvg-url="http://epg.c/x.xml"
            #EXTGRP:Esportes
            #EXTINF:-1 catchup="default" catchup-days="7" catchup-source="http://h/timeshift/{utc},{duration}.ts" tvg-id="sportv",SporTV
            #EXTVLCOPT:http-user-agent=Agente/1
            #EXTVLCOPT:http-referrer=http://ref/
            #EXTVLCOPT:network-caching=1000
            http://h/live/u/p/10.ts
            #EXTINF:-1,Canal Sem Nada
            http://h/live/u/p/11.ts
            """.trimIndent()
        )
        assertEquals(2, l.size)
        assertEquals("SporTV", l[0].name)
        assertEquals("Esportes", l[0].group)
        assertEquals("sportv", l[0].tvgId)
        assertEquals("Agente/1", l[0].headers["User-Agent"])
        assertEquals("http://ref/", l[0].headers["Referer"])
        assertEquals(2, l[0].headers.size)
        assertEquals("Sem grupo", l[1].group)
        assertTrue(l[1].headers.isEmpty())
        val tvg = M3uParser.parse(
            "#EXTM3U url-tvg=\"http://epg.a/guia.xml.gz,http://epg.b/guia.xml\" x-tvg-url=\"http://epg.c/x.xml\"\n".reader().buffered()
        ).tvgUrls
        assertEquals(listOf("http://epg.a/guia.xml.gz", "http://epg.b/guia.xml", "http://epg.c/x.xml"), tvg)
    }

    @Test
    fun m3u07_orphanExtinfDoesNotLeakIntoNextEntry() {
        // #EXTINF sem URL (lista cortada/editada à mão) seguido de outra entrada
        val l = m3u(
            """
            #EXTM3U
            #EXTINF:-1 http-user-agent="AgenteDoCanalQuebrado",Canal Quebrado
            #EXTGRP:Adultos
            #EXTINF:-1,Discovery Kids
            http://h/live/u/p/20.ts
            """.trimIndent()
        )
        assertEquals(1, l.size)
        assertEquals("Discovery Kids", l[0].name)
        assertEquals("grupo da entrada órfã vazou para a próxima", "Sem grupo", l[0].group)
        assertNull("User-Agent da entrada órfã vazou para a próxima", l[0].headers["User-Agent"])
    }

    @Test
    fun m3u08_extinfAtEndAndUrlWithoutExtinfAndOtherSchemes() {
        val l = m3u(
            """
            http://h/hls/canal-sem-extinf/index.m3u8
            #EXTINF:-1,RTP
            rtmp://media.h/live/rtp
            #EXTINF:-1,Multicast
            udp://@239.1.1.1:1234
            #EXTINF:-1,Último sem URL
            """.trimIndent()
        )
        assertEquals(listOf("index.m3u8", "RTP", "Multicast"), l.map { it.name })
        assertTrue(l.all { it.kind == ContentKind.LIVE })
    }

    @Test
    fun m3u09_accentsEmojiAndLowercaseTags() {
        val l = m3u(
            """
            #extm3u
            #extinf:-1 group-title="⚽ Esportes ⚽",ESPN Brasil ᴴᴰ 🇧🇷
            http://h/live/u/p/1.ts
            #EXTINF:-1 group-title="Ação & Aventura",Coração Valente (1995)
            http://h/movie/u/p/2.mkv
            """.trimIndent()
        )
        assertEquals("ESPN Brasil ᴴᴰ 🇧🇷", l[0].name)
        assertEquals("⚽ Esportes ⚽", l[0].group)
        assertEquals(ContentKind.MOVIE, l[1].kind)
        assertEquals("Coração Valente", LibraryBuilder.fromChannels(l).movies.single().name)
    }

    @Test
    fun m3u10_relativeUrlIsNotSilentlyDropped() {
        // listas geradas por scripts/HLS usam caminho relativo à própria lista
        val l = m3u(
            """
            #EXTM3U
            #EXTINF:-1,Canal Relativo
            canais/canal1.m3u8
            """.trimIndent()
        )
        assertEquals("entrada com URL relativa sumiu sem aviso", 1, l.size)
    }

    @Test
    fun m3u11_urlWithSpacesAndKodiHeaders() {
        val l = m3u(
            """
            #EXTINF:-1 group-title="Filmes",Meu Filme (2020)
            http://h/vod/Meu Filme (2020).mp4|User-Agent=VLC%2F3.0&Referer=http://r/
            """.trimIndent()
        )
        assertEquals(1, l.size)
        assertEquals("http://h/vod/Meu Filme (2020).mp4", l[0].url)
        assertEquals("VLC/3.0", l[0].headers["User-Agent"])
        assertEquals(ContentKind.MOVIE, l[0].kind)
    }

    @Test
    fun m3u12_durationDoesNotChangeClassification() {
        val l = m3u(
            """
            #EXTINF:-1 group-title="Abertos",Globo
            http://h/u/p/1.ts
            #EXTINF:0 group-title="Abertos",SBT
            http://h/u/p/2.ts
            #EXTINF:7200 group-title="Abertos",Band
            http://h/u/p/3.ts
            """.trimIndent()
        )
        assertEquals(listOf(ContentKind.LIVE, ContentKind.LIVE, ContentKind.LIVE), l.map { it.kind })
    }

    @Test
    fun m3u13_duplicatesAreKept_documented() {
        // comportamento atual: duplicadas idênticas ficam todas (ver "Suspeitas" no relatório)
        val e = "#EXTINF:-1 group-title=\"Filmes\",Duna (2021)\nhttp://h/movie/u/p/9.mp4\n"
        val l = m3u("#EXTM3U\n$e$e")
        assertEquals(2, l.size)
        val lib = LibraryBuilder.fromChannels(l)
        assertEquals(2, lib.movies.size)
        assertEquals(1, lib.movies.map { it.id }.toSet().size)
    }

    @Test
    fun m3u14_hugeList100kEntries() {
        val sb = StringBuilder(100_000 * 120)
        sb.append("#EXTM3U\n")
        for (i in 0 until 100_000) {
            when (i % 3) {
                0 -> sb.append("#EXTINF:-1 tvg-id=\"c$i\" tvg-logo=\"http://l/$i.png\" group-title=\"Canais $i\",Canal $i HD\nhttp://h:80/live/u/p/$i.ts\n")
                1 -> sb.append("#EXTINF:-1 group-title=\"Filmes\",Filme $i (2020)\nhttp://h:80/movie/u/p/$i.mp4\n")
                else -> sb.append("#EXTINF:-1 group-title=\"Séries\",Série ${i % 500} S01E${i % 20 + 1}\nhttp://h:80/series/u/p/$i.mkv\n")
            }
        }
        val text = sb.toString()
        System.gc()
        val rt = Runtime.getRuntime()
        val before = rt.totalMemory() - rt.freeMemory()
        val t0 = System.nanoTime()
        val l = m3u(text)
        val lib = LibraryBuilder.fromChannels(l)
        val ms = (System.nanoTime() - t0) / 1_000_000
        val after = rt.totalMemory() - rt.freeMemory()
        println("QA-Marcos: 100k entradas em ${ms} ms, ~${(after - before) / 1_048_576} MB")
        assertEquals(100_000, l.size)
        assertEquals(33_333, lib.movies.size)
        assertEquals(33_334, l.count { it.kind == ContentKind.LIVE })
        assertTrue("100 mil entradas demoraram $ms ms", ms < 15_000)
    }

    // ================================================================== 2. classificação

    @Test
    fun cls01_xtreamPathAlwaysWins() {
        val rows = ArrayList<Row>()
        val exts = listOf(".ts", ".m3u8", ".mp4", ".mkv", ".avi", "", ".ts?token=abc", ".mp4?token=a/b")
        val groups = listOf("Canais", "Filmes", "Séries", "Filmes 2024", "Canais | Filmes 24h", "VOD", "Lançamentos")
        val names = listOf("Dark S01E02", "Dark 1x02", "Dark Temporada 1 Episódio 2", "Duna (2023)", "Chaves 24 horas", "Globo")
        for (e in exts) for (g in groups) for (n in names) {
            rows += Row("http://h:80/live/u/p/1$e", g, n, ContentKind.LIVE)
            rows += Row("http://h:80/movie/u/p/1$e", g, n, ContentKind.MOVIE)
            rows += Row("http://h:80/series/u/p/1$e", g, n, ContentKind.SERIES)
        }
        checkMatrix(rows)
    }

    @Test
    fun cls02_noPathMatrix() {
        val L = ContentKind.LIVE; val M = ContentKind.MOVIE; val S = ContentKind.SERIES
        val rows = listOf(
            // transmissão (.ts / .m3u8 / sem extensão / com token)
            Row("http://h/u/p/1.ts", "Canais", "Globo", L),
            Row("http://h/u/p/1.ts", "Filmes", "Telecine Action", L),
            Row("http://h/u/p/1.m3u8", "Filmes 2024", "HBO 2", L),
            Row("http://h/u/p/1", "VOD", "Megapix", L),
            Row("http://h/u/p/1.ts", "Canais | Filmes 24h", "Duna (2023)", L),
            Row("http://h/u/p/1.ts", "Canais | Filmes 24h", "Velozes 24 Horas", L),
            Row("http://h/u/p/1.ts", "Filmes", "Chaves 24 horas", L),
            Row("http://h/u/p/1.ts", "Séries", "The Office 24h", L),
            Row("http://h/u/p/1.ts", "Canais", "Dark S01E02", L),
            Row("http://h/u/p/1.ts", "Filmes", "Duna (2023)", M),
            Row("http://h/u/p/1.m3u8?token=abc", "Filmes 2024", "Duna (2023)", M),
            Row("http://h/u/p/1", "Lançamentos", "Duna (2023)", M),
            Row("http://h/u/p/1.ts", "VOD", "Duna (2023)", M),
            Row("http://h/u/p/1.ts", "Canais", "Duna (2023)", L),
            Row("http://h/u/p/1.ts", "Séries", "Dark S01E02", S),
            Row("http://h/u/p/1.m3u8", "VOD", "Dark S01E02", S),
            Row("http://h/u/p/1.ts", "Sem grupo", "Dark 1x02", S),
            Row("http://h/u/p/1", "Lançamentos", "Dark Temporada 1 Episódio 2", S),
            Row("http://h/u/p/1.ts?token=x", "Filmes", "Breaking Bad S05E14 (2013)", S),
            Row("http://h/u/p/1.ts", "Séries Netflix", "Dark Episódio 3", S),
            Row("http://h/u/p/1.ts", "Filmes", "Blade Runner 2049", L), // sem ano: precisa de prova forte
            Row("http://h/u/p/1.ts", "Filmes", "Apollo 13 (1995)", M),
            Row("http://h/u/p/1.ts", "Filmes", "1917 (2019)", M),
            Row("http://h/u/p/1.TS", "Filmes", "Duna (2023)", M),
            // arquivos de vídeo
            Row("http://h/u/p/1.mp4", "Canais", "Globo", M),
            Row("http://h/u/p/1.mkv?token=abc", "Filmes 2024", "Duna (2023)", M),
            Row("http://h/u/p/1.avi", "Lançamentos", "Duna (2023)", M),
            Row("http://h/u/p/1.MP4", "VOD", "Blade Runner 2049 (2017)", M),
            Row("http://h/u/p/1.mp4", "Filmes", "Apollo 13", M),
            Row("http://h/u/p/1.mp4", "Filmes", "T2 Trainspotting (2017)", M),
            Row("http://h/u/p/1.mp4", "Filmes", "Rally 4x4 (2010)", M),
            Row("http://h/u/p/1.mp4", "Filmes", "Temporada de Caça (2006)", M),
            Row("http://h/u/p/1.mkv", "Filmes", "Dark S01E02", S),
            Row("http://h/u/p/1.avi", "Sem grupo", "Friends 1x02", S),
            Row("http://h/u/p/1.mp4", "Séries", "Dark Temporada 1 Episódio 2", S),
            Row("http://h/u/p/1.mp4", "Filmes e Séries", "Duna (2023)", M),
            Row("http://h/u/p/1.mp4", "Canais | Filmes 24h", "Duna (2023)", M),
        )
        checkMatrix(rows)
    }

    @Test
    fun cls03_movieTitlesWithChapterOrEpisodeWordStayMovies() {
        // filmes famosos cujo título tem "Capítulo N" / "Episódio N" (lista M3U comum, arquivo .mp4)
        val M = ContentKind.MOVIE
        checkMatrix(
            listOf(
                Row("http://h/vod/1.mp4", "Filmes", "John Wick: Capítulo 4 (2023)", M),
                Row("http://h/vod/2.mp4", "Filmes", "It: Capítulo 2 (2019)", M),
                Row("http://h/vod/3.mkv", "Filmes", "Star Wars: Episódio 4 - Uma Nova Esperança (1977)", M),
                Row("http://h/vod/4.mp4", "Lançamentos", "John Wick: Capítulo 4", M),
            )
        )
    }

    @Test
    fun cls04_movieTitlesContainingLiveWordsStayMovies() {
        // "canal"/" live " casam como pedaço de palavra no NOME do filme (com ano, em grupo de filmes)
        val M = ContentKind.MOVIE
        checkMatrix(
            listOf(
                Row("http://h/vod/1.m3u8", "Filmes", "Os Canalhas (2009)", M),
                Row("http://h/vod/2.m3u8", "Filmes", "Live by Night (2016)", M),
                Row("http://h/vod/3.ts", "Lançamentos", "Duro de Matar 4.0 - Live Free or Die Hard (2007)", M),
            )
        )
    }

    @Test
    fun cls05_parsedListEndToEnd() {
        val l = m3u(
            """
            #EXTM3U
            #EXTINF:-1 group-title="Canais | Filmes 24h",Rocky 24h
            http://h/u/p/1.ts
            #EXTINF:-1 group-title="Filmes 2024",Duna Parte 2 (2024)
            http://h/u/p/2.m3u8?token=x
            #EXTINF:-1 group-title="Séries",Dark S01E01
            http://h/u/p/3.ts
            #EXTINF:-1 group-title="Séries",Dark S01E02
            http://h/u/p/4.ts
            #EXTINF:-1 group-title="Séries",Dark Temporada 2 Episódio 1
            http://h/u/p/5.ts
            """.trimIndent()
        )
        assertEquals(listOf(ContentKind.LIVE, ContentKind.MOVIE, ContentKind.SERIES, ContentKind.SERIES, ContentKind.SERIES), l.map { it.kind })
        val lib = LibraryBuilder.fromChannels(l)
        assertEquals(listOf("Duna Parte 2"), lib.movies.map { it.name })
        assertEquals(1, lib.series.size)
        assertEquals(listOf(1 to 1, 1 to 2, 2 to 1), lib.series[0].episodes.map { it.season to it.number })
    }

    // ================================================================== 3. Xtream

    @Test
    fun xt01_vodNumbersAsTextNullsAndMissingFields() {
        val cats = XtreamApi.parseCategories(
            """[{"category_id":"5","category_name":"Ação"},{"category_id":6,"category_name":""},
               {"category_id":null,"category_name":"X"},{"category_name":"Sem id"}]""".reader()
        )
        assertEquals(mapOf("5" to "Ação", "6" to "Outros"), cats)
        val v = XtreamApi.parseVodStreams(
            """[
              {"stream_id":"101","name":"Duna (2021)","category_id":5,"rating":"8.5","added":"1690000000","container_extension":"mkv","stream_icon":""},
              {"stream_id":102,"name":1917,"category_id":"6","rating":8.2,"added":null,"container_extension":null},
              {"stream_id":"103","name":"Filme N/A","category_id":"99","rating":"N/A","container_extension":""},
              {"stream_id":"104","title":"Só Title","rating":"","container_extension":".MP4"},
              {"stream_id":"105","name":"Vírgula","rating":"7,5","year":"N/A"},
              {"stream_id":"106","name":"   "},
              {"stream_id":null,"name":"Sem id"},
              {"name":"Sem id 2"}
            ]""".reader(), cats, api
        )
        assertEquals(listOf("Duna", "1917", "Filme N/A", "Só Title", "Vírgula"), v.map { it.name })
        assertEquals("2021", v[0].year)
        assertEquals(8.5f, v[0].rating!!, 0.001f)
        assertEquals(1690000000L, v[0].added)
        assertEquals("http://srv.tv:8080/movie/u/p/101.mkv", v[0].url)
        assertNull(v[0].poster)
        assertEquals("Ação", v[0].category)
        assertEquals(102, v[1].xtreamId)
        assertNull(v[1].year)
        assertEquals("http://srv.tv:8080/movie/u/p/102.mp4", v[1].url)
        assertEquals("Outros", v[1].category)
        assertNull(v[2].rating)
        assertEquals("Outros", v[2].category)
        assertEquals("http://srv.tv:8080/movie/u/p/103.mp4", v[2].url)
        assertNull(v[3].rating)
        assertEquals("http://srv.tv:8080/movie/u/p/104.MP4", v[3].url)
        assertEquals(7.5f, v[4].rating!!, 0.001f)
        assertNull(v[4].year)
    }

    @Test
    fun xt02_ageInManyFieldsAndFormats() {
        fun ageOf(field: String, value: String): Int? =
            XtreamApi.parseVodStreams("""[{"stream_id":"1","name":"F","$field":"$value"}]""".reader(), emptyMap(), api).single().age
        val cases = listOf(
            "age" to "16" to 16, "age" to "+16" to 16, "age" to "16 anos" to 16, "age" to "L" to 0,
            "age" to "Livre" to 0, "age" to "A16" to 16, "mpaa_rating" to "PG-13" to 14, "certification" to "R" to 16,
            "classificacao" to "14" to 14, "content_rating" to "TV-MA" to 16, "age_rating" to "18+" to 18,
            "parental_rating" to "12A" to 12, "rating_mpaa" to "NC-17" to 18, "certificate" to "15" to 16,
            "age" to "N/A" to null, "age" to "" to null,
        )
        val bad = cases.mapNotNull { (fv, exp) ->
            val got = ageOf(fv.first, fv.second)
            if (got != exp) "${fv.first}=\"${fv.second}\" esperado=$exp obtido=$got" else null
        }
        assertTrue(bad.joinToString("\n"), bad.isEmpty())
        // campo vazio cai para o próximo campo
        val m = XtreamApi.parseVodStreams(
            """[{"stream_id":"1","name":"F","age":"","mpaa_rating":"PG-13"}]""".reader(), emptyMap(), api
        ).single()
        assertEquals(14, m.age)
    }

    @Test
    fun xt03_ageFormatsWithDescriptorsAreNotLost() {
        // formatos reais (EUA/TMDB) com descritores ou texto: não podem virar "sem classificação"
        val cases = mapOf(
            "TV-MA-LV" to 16, "TVMA" to 16, "Rated R" to 16, "L - Livre" to 0, "Livre para todos os públicos" to 0,
        )
        val bad = cases.mapNotNull { (raw, exp) ->
            val got = AgeRating.parse(raw)
            if (got != exp) "\"$raw\" esperado=$exp obtido=$got" else null
        }
        assertTrue(bad.joinToString("\n"), bad.isEmpty())
    }

    @Test
    fun xt04_seriesListAndSeriesInfoEdgeCases() {
        val s = XtreamApi.parseSeries(
            """[{"series_id":7,"name":"Dark (2017)","rating":"N/A","releaseDate":"N/A","cover":null,"category_id":"1"},
                {"series_id":"8","name":"Sem Data","release_date":"2019-03-01","rating":"9"}]""".reader(),
            mapOf("1" to "Netflix")
        )
        assertEquals(listOf("Dark", "Sem Data"), s.map { it.name })
        assertEquals("2017", s[0].year); assertNull(s[0].rating); assertNull(s[0].poster)
        assertEquals("2019", s[1].year)
        assertEquals("Outros", s[1].category)

        // sem temporadas / formatos vazios
        for (j in listOf("""{"info":{"name":"X"}}""", """{"info":[],"episodes":[]}""", """{"episodes":{}}""", """{"seasons":[],"episodes":null}""", "", "[]", "null")) {
            assertEquals(j, 0, XtreamApi.parseSeriesInfo(j, api).episodes.size)
        }

        // episódios fora de ordem, número como texto, nome vazio, extensão ausente
        val d = XtreamApi.parseSeriesInfo(
            """{"info":{"name":"Dark","releaseDate":"2017-12-01"},"episodes":{
                "2":[{"id":"21","episode_num":"1","title":"","season":2},{"id":"20","episode_num":"10","title":"Dark - S02E10 - Fim"}],
                "1":[{"id":"12","episode_num":"10","title":"   ","container_extension":"mkv"},
                     {"id":"11","episode_num":"9","title":null,"container_extension":""},
                     {"id":"13","episode_num":2,"title":"S01E02"},
                     {"title":"Sem id"}]
            }}""",
            api
        )
        assertEquals(listOf(1 to 2, 1 to 9, 1 to 10, 2 to 1, 2 to 10), d.episodes.map { it.season to it.number })
        assertEquals(listOf("S01E02", "Episódio 9", "Episódio 10", "Episódio 1", "Fim"), d.episodes.map { it.title })
        assertEquals("http://srv.tv:8080/series/u/p/11.mp4", d.episodes[1].url)
        assertEquals("http://srv.tv:8080/series/u/p/12.mkv", d.episodes[2].url)
        assertEquals("2017", d.year)
    }

    @Test
    fun xt05_detailsYearMustBeAYear() {
        // painéis mandam "N/A", "" ou data no formato brasileiro em releasedate
        val vod = XtreamApi.parseVodInfo("""{"info":{"releasedate":"N/A","rating":"N/A","duration":"01:30:00"}}""")
        assertNull(vod.rating)
        assertEquals(5400, vod.durationSecs)
        assertNull("ano de filme inválido exibido: '${vod.year}'", vod.year)
        val vod2 = XtreamApi.parseVodInfo("""{"info":{"releasedate":"15/08/2019"}}""")
        assertTrue("ano de filme inválido exibido: '${vod2.year}'", vod2.year == null || vod2.year == "2019")
        val ser = XtreamApi.parseSeriesInfo("""{"info":{"releaseDate":"N/A"},"episodes":[]}""", api)
        assertNull("ano de série inválido exibido: '${ser.year}'", ser.year)
    }

    // ================================================================== 4. XMLTV

    @Test
    fun epg01_timezones() {
        assertEquals(utc(2026, 11, 25, 14, 30), XmltvParser.parseTime("20261125143000 +0000"))
        assertEquals(utc(2026, 11, 25, 14, 30, "-03:00"), XmltvParser.parseTime("20261125143000 -0300"))
        assertEquals(utc(2026, 11, 25, 14, 30, "+05:30"), XmltvParser.parseTime("20261125143000 +0530"))
        assertEquals(utc(2026, 11, 25, 14, 30, "-03:00"), XmltvParser.parseTime("20261125143000-0300"))
        assertEquals(utc(2026, 11, 25, 14, 30), XmltvParser.parseTime("20261125143000")) // sem fuso = UTC (DTD XMLTV)
        assertEquals(utc(2026, 11, 25, 14, 30), XmltvParser.parseTime("202611251430 +0000"))
        assertEquals(utc(2026, 11, 25, 14, 30), XmltvParser.parseTime("20261125143000 UTC"))
        // horário de verão: mesmo horário local, ofsets diferentes (EUA, 01/11/2026)
        assertEquals(3_600_000L, XmltvParser.parseTime("20261101013000 -0500") - XmltvParser.parseTime("20261101013000 -0400"))
        // virada de ano e 29/02
        assertEquals(utc(2028, 2, 29, 23, 0), XmltvParser.parseTime("20280301020000 +0300"))
        assertEquals(utc(2026, 12, 31, 23, 30), XmltvParser.parseTime("20270101013000 +0200"))
    }

    @Test
    fun epg02_invalidTimesAreRejected() {
        assertEquals(-1L, XmltvParser.parseTime(null))
        assertEquals(-1L, XmltvParser.parseTime(""))
        assertEquals(-1L, XmltvParser.parseTime("2026112514"))
        assertEquals(-1L, XmltvParser.parseTime("abcdefghijklmn"))
        // mês 13, hora 25, minuto 61: deveria ser recusado, não "rolar" para outra data
        assertEquals(-1L, XmltvParser.parseTime("20261340256100 +0000"))
    }

    @Test
    fun epg03_doctypeEntitiesMultipleNamesAndChannelWithoutProgrammes() {
        val xml = """<?xml version="1.0" encoding="UTF-8"?>
            <!DOCTYPE tv SYSTEM "xmltv.dtd">
            <tv generator-info-name="x">
              <channel id="Globo.BR "><display-name>Globo SP</display-name><display-name lang="pt">Rede Globo</display-name></channel>
              <channel id="vazio.br"><display-name>Canal Vazio</display-name></channel>
              <programme start="20261125120000 +0000" stop="20261125130000 +0000" channel="globo.br">
                <title lang="pt">Tom &amp; Jerry &#8211; Cl&#225;ssicos &lt;HD&gt;</title><desc><![CDATA[Gato & rato]]></desc>
              </programme>
            </tv>"""
        val epg = xmltv(xml, emptySet(), setOf(EpgData.nameKey("Rede Globo"), EpgData.nameKey("Canal Vazio")))
        val p = epg.programmes(Channel("REDE GLOBO HD", "u1"))
        assertEquals(1, p.size)
        assertEquals("Tom & Jerry – Clássicos <HD>", p[0].title)
        assertEquals("Gato & rato", p[0].desc)
        assertTrue(epg.programmes(Channel("Canal Vazio", "u2")).isEmpty())
    }

    @Test
    fun epg04_htmlEntityOrBareAmpersandDoesNotKillWholeGuide() {
        // XMLTV de painel com &nbsp; ou "&" sem escapar: o resto do guia não pode ser perdido
        val xml = """<tv>
            <channel id="a"><display-name>A</display-name></channel>
            <programme start="20261125120000 +0000" stop="20261125130000 +0000" channel="a"><title>Jornal&nbsp;Hoje</title></programme>
            <programme start="20261125130000 +0000" stop="20261125140000 +0000" channel="a"><title>Novela</title></programme>
            </tv>"""
        val b = XmltvParser.Builder()
        val err = runCatching {
            XmltvParser.parse(KXmlParser().apply { setInput(xml.reader()) }, setOf("a"), emptySet(), 0, Long.MAX_VALUE, b)
        }.exceptionOrNull()
        assertNull("guia inteiro abortado por uma entidade HTML: $err", err)
        assertEquals(2, b.build(0).programmes(Channel("A", "u", tvgId = "a")).size)
    }

    @Test
    fun epg05_programmeWithoutStopIsKept() {
        // "stop" é opcional no XMLTV: o fim é o início do próximo programa
        val xml = """<tv><channel id="a"><display-name>A</display-name></channel>
            <programme start="20261125120000 +0000" channel="a"><title>Um</title></programme>
            <programme start="20261125130000 +0000" channel="a"><title>Dois</title></programme>
            <programme start="20261125140000 +0000" stop="20261125150000 +0000" channel="a"><title>Três</title></programme>
            </tv>"""
        val titles = xmltv(xml, setOf("a")).programmes(Channel("A", "u", tvgId = "a")).map { it.title }
        assertEquals(listOf("Um", "Dois", "Três"), titles)
    }

    @Test
    fun epg06_overlapsWindowAndOrdering() {
        val xml = """<tv><channel id="a"><display-name>A</display-name></channel>
            <programme start="20261125140000 +0000" stop="20261125150000 +0000" channel="a"><title>C</title></programme>
            <programme start="20261125120000 +0000" stop="20261125130000 +0000" channel="a"><title>A</title></programme>
            <programme start="20261125123000 +0000" stop="20261125133000 +0000" channel="a"><title>A-sobreposto</title></programme>
            <programme start="20261125130000 +0000" stop="20261125140000 +0000" channel="a"><title>B</title></programme>
            <programme start="20261125090000 -0300" stop="20261125100000 -0300" channel="a"><title>A-duplicado-outro-fuso</title></programme>
            <programme start="20261125200000 +0000" stop="20261125190000 +0000" channel="a"><title>stop-antes-do-start</title></programme>
            <programme start="20261201000000 +0000" stop="20261201010000 +0000" channel="a"><title>fora-da-janela</title></programme>
            <programme start="20261125120000 +0000" stop="20261125130000 +0000" channel="nao-pedido"><title>X</title></programme>
            </tv>"""
        val epg = xmltv(xml, setOf("a"), from = utc(2026, 11, 25, 0, 0), to = utc(2026, 11, 26, 0, 0))
        val ps = epg.programmes(Channel("A", "u", tvgId = "A"))
        assertEquals(listOf("A", "B", "C"), ps.map { it.title })
        for (i in 1 until ps.size) assertTrue(ps[i].start >= ps[i - 1].stop)
        assertEquals("B", epg.now(Channel("A", "u2", tvgId = "a"), utc(2026, 11, 25, 13, 15))?.title)
        assertEquals("C", epg.next(Channel("A", "u3", tvgId = "a"), utc(2026, 11, 25, 13, 15))?.title)
        assertEquals(1, epg.channelCount)
    }

    @Test
    fun epg07_gzipStreamReadable() {
        // o app detecta 1f 8b e descompacta (EpgRepository); aqui só garantimos que o parser lê o fluxo descompactado
        val xml = """<tv><channel id="a"><display-name>A</display-name></channel>
            <programme start="20261125120000 +0000" stop="20261125130000 +0000" channel="a"><title>Ação</title></programme></tv>"""
        val bos = java.io.ByteArrayOutputStream()
        java.util.zip.GZIPOutputStream(bos).use { it.write(xml.toByteArray(Charsets.UTF_8)) }
        val bytes = bos.toByteArray()
        assertEquals(0x1f, bytes[0].toInt() and 0xff); assertEquals(0x8b, bytes[1].toInt() and 0xff)
        val xpp = KXmlParser().apply { setInput(java.util.zip.GZIPInputStream(bytes.inputStream()), "UTF-8") }
        val b = XmltvParser.Builder()
        XmltvParser.parse(xpp, setOf("a"), emptySet(), 0, Long.MAX_VALUE, b)
        assertEquals("Ação", b.build(0).programmes(Channel("A", "u", tvgId = "a")).single().title)
    }

    // ================================================================== 5. Esportes

    private val now = utc(2026, 11, 29, 18, 0)
    private val h = 3_600_000L
    private val chSport = Channel("SporTV HD", "sport", tvgId = "sport", group = "Esportes")
    private val chFilm = Channel("Telecine Action", "film", tvgId = "film", group = "Filmes")
    private val chNews = Channel("GloboNews", "news", tvgId = "news", group = "Notícias")
    private val chOpen = Channel("Globo SP", "open", tvgId = "open", group = "Abertos")
    private val ch24 = Channel("Ação 24h", "h24", tvgId = "h24", group = "Canais 24h")
    private val chKids = Channel("Tooncast", "kids", tvgId = "kids", group = "Infantil")

    private fun events(progs: Map<String, List<Programme>>, chans: List<Channel> = listOf(chSport, chFilm, chNews, chOpen, ch24, chKids)) =
        SportsEvents.find(chans, EpgData(progs, emptyMap(), now), now)

    @Test
    fun sp01_channelTypeTimesTitleMatrix() {
        val past = now - 3 * h; val cur = now - h / 2; val fut = now + 2 * h
        fun p(start: Long, title: String, flags: Int = 0, desc: String? = null) = Programme(start, start + 2 * h, title, desc, flags)
        val progs = mapOf(
            "sport" to listOf(
                p(past, "Brasileirão: Grêmio x Inter"),                // já passou
                p(cur, "Flamengo x Vasco"),                            // ao vivo
                p(fut + h, "Melhores Momentos: Corinthians x Santos"), // reprise
                p(fut + 3 * h, "VT: Palmeiras x São Paulo"),           // reprise
                p(fut + 5 * h, "Globo Esporte"),
                p(fut + 7 * h, "Resenha Esportiva"),
                p(fut + 9 * h, "NBA: Lakers vs Celtics"),
            ),
            "film" to listOf(
                p(cur, "Rocky IV", Programme.FILM or Programme.SPORT),
                p(fut, "Ford vs Ferrari", 0, "Filme estrelado por Matt Damon"),
                p(fut + 2 * h, "Duelo de Titãs x Rocky"),
            ),
            "news" to listOf(
                p(cur, "Ao vivo: Jornal das Dez"),
                p(fut, "Brasil x Argentina: o que esperar"),
            ),
            "open" to listOf(
                p(cur, "Novela das Seis"),
                p(fut, "Ao vivo: Libertadores - Palmeiras x Boca"),
                p(fut + 2 * h, "Temperatura Máxima: Creed (2015)"),
                p(fut + 30 * h, "Copa do Brasil: Final"),               // além de 24 h
            ),
            "h24" to listOf(p(cur, "Mad Max: Estrada da Fúria")),
        )
        val ev = events(progs)
        assertEquals(
            listOf("Flamengo x Vasco", "Ao vivo: Libertadores - Palmeiras x Boca", "NBA: Lakers vs Celtics"),
            ev.map { it.programme.title }
        )
        assertEquals(listOf(true, false, false), ev.map { it.live })
    }

    @Test
    fun sp02_liveConfirmedFirst() {
        val progs = mapOf(
            "open" to listOf(Programme(now - h, now + h, "Ao vivo: Brasileirão - Bahia x Vitória", null)),
            "sport" to listOf(Programme(now - h / 2, now + h, "Futebol: Campeonato Inglês", null)),
            "news" to listOf(Programme(now - 10 * 60_000L, now + h, "Copa do Brasil: Final - Ceará x Fortaleza", null, Programme.LIVE)),
        )
        val ev = events(progs)
        assertEquals(3, ev.size)
        assertTrue(ev.all { it.live })
        // confirmados "ao vivo" (guia ou título) antes do jogo sem confirmação
        assertEquals("Futebol: Campeonato Inglês", ev.last().programme.title)
    }

    @Test
    fun sp03_preGameShowWithMatchupIsNotTheGame() {
        // "Aquecimento"/"Pré-jogo"/"Resenha" + confronto: programa de estúdio. Pior: ele vira a
        // "primeira exibição" do jogo e o jogo de verdade (1 h depois) é descartado como reexibição.
        val progs = mapOf(
            "sport" to listOf(
                Programme(now - h / 2, now + h / 2, "Aquecimento: Flamengo x Vasco", null),
                Programme(now + h / 2, now + 2 * h + h / 2, "Brasileirão: Flamengo x Vasco", null),
                Programme(now + 3 * h, now + 4 * h, "Pós-jogo: Flamengo x Vasco", null),
                Programme(now + 5 * h, now + 6 * h, "Mesa Redonda: Corinthians x Palmeiras", null),
            )
        )
        val titles = events(progs).map { it.programme.title }
        assertEquals(listOf("Brasileirão: Flamengo x Vasco"), titles)
    }

    @Test
    fun sp04_cartoonsAndMoviesWithRaceOrFightWordsAreNotEvents() {
        // "Corrida"/"Luta" contam como competição E como palavra de evento em qualquer canal
        val progs = mapOf(
            "kids" to listOf(Programme(now - 10 * 60_000L, now + 20 * 60_000L, "Corrida Maluca", null)),
            "h24" to listOf(Programme(now + h, now + 3 * h, "Corrida Mortal", null)),
            "open" to listOf(Programme(now + 4 * h, now + 5 * h, "Luta pela Vida", null)),
        )
        val titles = events(progs).map { it.programme.title }
        assertEquals(emptyList<String>(), titles)
    }

    @Test
    fun sp05_sportCategoryOnOpenChannel() {
        val progs = mapOf(
            "open" to listOf(
                Programme(now - h / 2, now + h, "Flamengo x Vasco", null, Programme.SPORT),
                Programme(now + 2 * h, now + 4 * h, "Rocky Balboa", null, Programme.SPORT or Programme.FILM),
            ),
        )
        assertEquals(listOf("Flamengo x Vasco"), events(progs).map { it.programme.title })
    }

    // ================================================================== 6. AgeRating.fromTitle

    @Test
    fun age01_fromTitle() {
        val cases = listOf(
            "Filme [16]" to 16, "Filme (14+)" to 14, "Filme +16" to 16, "Filme 16+" to 16, "Filme (L)" to 0,
            "Filme [ 12 ]" to 12, "Filme (18 anos)" to 18, "Filme (+18)" to 18, "Kill Bill (2003) [18]" to 18,
            "Filme 1917" to null, "1917 (2019)" to null, "Apollo 13" to null, "Apollo 13 (1995)" to null,
            "Blade Runner 2049" to null, "Blade Runner 2049 (2017)" to null, "Sexta-Feira 13" to null,
            "Apollo 18 (2011)" to null, "Os 12 Macacos" to null, "Clube 2016+" to null, "Globo +1" to null,
            "L" to null, "Filme L" to null, "18 anos" to null, "" to null, "Blade Runner 2049 16+" to 16,
        )
        val bad = cases.mapNotNull { (t, exp) ->
            val got = AgeRating.fromTitle(t)
            if (got != exp) "\"$t\" esperado=$exp obtido=$got" else null
        }
        assertTrue(bad.joinToString("\n"), bad.isEmpty())
        assertNull(AgeRating.fromTitle(null))
    }
}
