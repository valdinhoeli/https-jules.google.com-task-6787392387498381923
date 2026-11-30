package com.iptv.player4k.qa

import com.iptv.player4k.data.AccountInfo
import com.iptv.player4k.data.Channel
import com.iptv.player4k.data.LibraryBuilder
import com.iptv.player4k.data.M3uParser
import com.iptv.player4k.data.Playlist
import com.iptv.player4k.data.PlaylistType
import com.iptv.player4k.data.XtreamApi
import com.iptv.player4k.data.XtreamCreds
import com.iptv.player4k.epg.EpgData
import com.iptv.player4k.epg.XmltvParser
import com.iptv.player4k.player.StreamFactory
import com.iptv.player4k.security.AgeRating
import com.iptv.player4k.security.Pin
import com.iptv.player4k.util.Trailer
import okhttp3.Headers
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.kxml2.io.KXmlParser
import java.io.File
import java.util.Random

/**
 * QA (Rafael) — fuzz e robustez dos parsers e da montagem de URLs, sem Android.
 *
 * Regras: nunca lançar exceção não tratada, nunca travar (timeouts), nunca ler arquivo local via XXE,
 * credenciais com caracteres especiais sempre codificadas corretamente.
 * Testes que FALHAM aqui apontam defeitos (ver qa/relatorios/rafael-seguranca.md).
 */
class RafaelRobustezTest {

    private fun m3u(s: String) = M3uParser.parse(s.reader().buffered())

    // ------------------------------------------------------------------ M3U

    private val m3uFrags = listOf(
        "#EXTM3U", "#EXTM3U url-tvg=\"http://e/g.xml,http://e/h.xml\"", "#EXTINF:-1", "#EXTINF:", "#EXTINF:0 ",
        "tvg-id=\"", "tvg-name=\"Nome\"", "group-title=\"", "\"", ",", ", ", "tvg-logo=\"http://l/x.png\"",
        "tvg-rating=\"18\"", "age=\"L\"", "#EXTGRP:", "#EXTVLCOPT:http-user-agent=", "#EXTVLCOPT:http-referrer=",
        "#EXTHTTP:{\"User-Agent\":\"x\"}", "#EXTHTTP:{", "http://h/1.ts", "https://h/a/b.m3u8?x=1", "rtsp://c/s",
        "/rel/path.mp4", "|User-Agent=VLC&Referer=http%3A%2F%2Fr", "|", "&", "=", "%", "%zz", "S01E02", "1x03",
        "Temporada 2 Episódio 5", "(2021)", "[16]", "+18", "Adultos", "\u0000", "\uFEFF", "\uFFFF", "☺", "ç",
        "\t", " ", "  ", "#", "##", "http://", "://", "a://b", "x".repeat(300), "\uD83D\uDE00", "\uD800",
    )

    private fun randomLine(r: Random): String = buildString {
        repeat(1 + r.nextInt(8)) { append(m3uFrags[r.nextInt(m3uFrags.size)]) }
    }

    @Test(timeout = 60_000)
    fun m3uFuzzNuncaLancaExcecao() {
        val r = Random(20261130L)
        repeat(5_000) { case ->
            val text = buildString {
                repeat(1 + r.nextInt(12)) { append(randomLine(r)).append(if (r.nextInt(5) == 0) "\r\n" else "\n") }
            }
            try {
                val res = m3u(text)
                res.channels.forEach { ch ->
                    // o player usa a URL e o nome; nunca podem ficar vazios
                    assertTrue("caso $case: url vazia", ch.url.isNotEmpty())
                    StreamFactory.candidatesFor(ch.url)
                }
            } catch (t: Throwable) {
                throw AssertionError("M3U caso $case lançou $t\n---\n$text", t)
            }
        }
    }

    @Test(timeout = 60_000)
    fun m3uComCemMilCanaisCarregaSemExplodir() {
        val sb = StringBuilder("#EXTM3U\n")
        repeat(100_000) { i ->
            sb.append("#EXTINF:-1 tvg-id=\"c$i\" tvg-logo=\"http://l/$i.png\" group-title=\"G${i % 50}\",Canal $i HD\n")
            sb.append("http://srv:8080/live/u/p/$i.ts\n")
        }
        val t0 = System.currentTimeMillis()
        val res = m3u(sb.toString())
        assertEquals(100_000, res.channels.size)
        println("[rafael] 100k canais em ${System.currentTimeMillis() - t0} ms")
    }

    /**
     * DEFEITO (regex quadrática): attrRegex = ([A-Za-z0-9_\-]+)\s*=\s*"..." sem âncora de início de
     * palavra. Uma linha #EXTINF com uma sequência longa de letras sem '=' custa O(n²):
     * 40 KB ≈ 12 s no JVM do PC (bem mais numa TV Box). O carregamento da lista "congela".
     */
    @Test(timeout = 3_000)
    fun m3uLinhaLongaSemIgualNaoTravaParser() {
        val line = "#EXTINF:-1 " + "a".repeat(30_000) + ",Canal\nhttp://h/1.ts\n"
        val t0 = System.currentTimeMillis()
        m3u(line)
        val ms = System.currentTimeMillis() - t0
        assertTrue("linha de 30 KB levou $ms ms (quadrático)", ms < 1_000)
    }

    /** Mesmo problema no cabeçalho #EXTM3U (mesma regex). */
    @Test(timeout = 3_000)
    fun m3uCabecalhoLongoNaoTrava() {
        val t0 = System.currentTimeMillis()
        m3u("#EXTM3U " + "x".repeat(30_000) + "\n#EXTINF:-1,A\nhttp://h/1.ts\n")
        val ms = System.currentTimeMillis() - t0
        assertTrue("cabeçalho de 30 KB levou $ms ms", ms < 1_000)
    }

    /**
     * DEFEITO (regex quadrática na classificação): nomes com muitos separadores ("A-----…-----B")
     * fazem reSE/reX/reLong/reEp (LibraryBuilder) backtrackar O(n²) para CADA canal.
     */
    @Test(timeout = 3_000)
    fun m3uNomeComMuitosSeparadoresNaoTrava() {
        val name = "A" + "-".repeat(12_000) + "B"
        val t0 = System.currentTimeMillis()
        m3u("#EXTINF:-1 group-title=\"Séries\",$name\nhttp://h/1.ts\n")
        val ms = System.currentTimeMillis() - t0
        assertTrue("nome de 12 KB levou $ms ms", ms < 1_000)
    }

    /**
     * DEFEITO (sem limite de tamanho): título/atributos/linhas não têm teto. Uma linha de dezenas de MB
     * vira um nome de dezenas de MB (mais searchKey normalizada, mais o retrato no disco) → OOM em
     * TV Box. Esperado: o parser cortar campos absurdos (ex.: nome ≤ 1 000 caracteres).
     */
    @Test(timeout = 30_000)
    fun m3uTituloGiganteEhLimitado() {
        val huge = "N".repeat(2_000_000)
        val res = m3u("#EXTINF:-1,$huge\nhttp://h/1.ts\n")
        assertEquals(1, res.channels.size)
        val ch = res.channels[0]
        assertTrue("nome com ${ch.name.length} caracteres e searchKey com ${ch.searchKey.length} (sem limite)", ch.name.length <= 1_000)
    }

    /**
     * DEFEITO: cabeçalhos vindos da lista (#EXTVLCOPT, #EXTHTTP, "|User-Agent=") não são validados.
     * Valores com acento/controle ou nomes com espaço fazem o OkHttp lançar IllegalArgumentException
     * ao montar a requisição → o canal nunca toca (erro genérico no player).
     */
    @Test
    fun m3uCabecalhosSaoValidosParaOkHttp() {
        val res = m3u(
            """
            #EXTM3U
            #EXTINF:-1,Acento no UA
            #EXTVLCOPT:http-user-agent=Navegação/1.0
            http://h/1.ts
            #EXTINF:-1,Header JSON com espaço no nome
            #EXTHTTP:{"X Bad":"1"}
            http://h/2.ts
            #EXTINF:-1,Kodi com quebra codificada
            http://h/3.ts|User-Agent=abc%0D%0AX-Injetado:%201&Referer=http://r/
            #EXTINF:-1,Kodi nome com espaço
            http://h/4.ts|Meu Header=1
            """.trimIndent()
        )
        val bad = ArrayList<String>()
        res.channels.forEach { ch ->
            ch.headers.forEach { (k, v) ->
                runCatching { Headers.Builder().add(k, v) }.onFailure { bad += "${ch.name}: '$k' -> ${it.message}" }
            }
        }
        assertTrue("cabeçalhos inválidos aceitos pelo parser:\n" + bad.joinToString("\n"), bad.isEmpty())
    }

    // ------------------------------------------------------------------ Regex em nomes (EPG / séries)

    /** DEFEITO (regex quadrática): EpgData.nameKey com muitos '[' ou '(' sem fechar → O(n²). */
    @Test(timeout = 3_000)
    fun nameKeyComColchetesAbertosNaoTrava() {
        val t0 = System.currentTimeMillis()
        EpgData.nameKey("[".repeat(25_000))
        val ms = System.currentTimeMillis() - t0
        assertTrue("nameKey de 25 KB levou $ms ms", ms < 1_000)
    }

    @Test(timeout = 30_000)
    fun regexesDeNomeFuzzNuncaLancam() {
        val r = Random(7L)
        val alphabet = "aZ09 -_.|:,()[]{}+xXsSeEtT#ªº°áç☺\u0000"
        repeat(5_000) {
            val s = buildString { repeat(r.nextInt(120)) { append(alphabet[r.nextInt(alphabet.length)]) } }
            try {
                LibraryBuilder.parseEpisode(s); LibraryBuilder.hasStrongEpisodeMarker(s); LibraryBuilder.hasEpisodeWord(s)
                LibraryBuilder.splitYear(s); LibraryBuilder.seriesKey(s); EpgData.nameKey(s)
                AgeRating.parse(s); AgeRating.fromTitle(s); AgeRating.isAdult(s)
                M3uParser.classify("http://h/$it", s, s)
            } catch (t: Throwable) {
                throw AssertionError("nome '$s' lançou $t", t)
            }
        }
    }

    // ------------------------------------------------------------------ Xtream JSON

    private val validVod = """[{"num":1,"name":"Filme (2020)","stream_id":"10","stream_icon":"http://i/1.jpg","rating":"7.5",
        |"added":"1700000000","category_id":"3","container_extension":"mkv","age":"16","youtube_trailer":"dQw4w9WgXcQ"},
        |{"name":"Outro","stream_id":11,"category_id":null}]""".trimMargin()
    private val validSeriesInfo = """{"info":{"name":"S","plot":"p","cover":"http://c/1.jpg","rating":"8"},
        |"episodes":{"1":[{"id":"100","episode_num":1,"title":"S01E01 - Piloto","container_extension":"mp4",
        |"info":{"duration":"00:45:00","movie_image":"http://m/1.jpg"}}],"2":[{"id":"200","season":2}]}}""".trimMargin()

    private val INSERTS = "{[]}\",:0-eE.\\nu<>&;/!?\uD83D"

    private fun mutate(r: Random, s: String): String {
        val sb = StringBuilder(s)
        repeat(1 + r.nextInt(6)) {
            if (sb.isEmpty()) return@repeat
            val i = r.nextInt(sb.length)
            when (r.nextInt(6)) {
                0 -> sb.deleteCharAt(i)
                1 -> sb.insert(i, INSERTS[r.nextInt(INSERTS.length)])
                2 -> sb.setLength(i) // resposta cortada
                3 -> sb.insert(i, sb.substring(i, minOf(sb.length, i + r.nextInt(30))))
                4 -> sb.setCharAt(i, (r.nextInt(0x3000)).toChar())
                else -> sb.insert(i, "\"" + "9".repeat(r.nextInt(400)) + "\"")
            }
        }
        return sb.toString()
    }

    @Test(timeout = 60_000)
    fun xtreamJsonFuzzNuncaLanca() {
        val api = XtreamApi(XtreamCreds("http://s:8080", "u", "p"))
        val r = Random(42L)
        repeat(4_000) { case ->
            val vod = mutate(r, validVod)
            val si = mutate(r, validSeriesInfo)
            try {
                XtreamApi.parseCategories(vod.reader())
                XtreamApi.parseVodStreams(vod.reader(), mapOf("3" to "Ação"), api)
                XtreamApi.parseSeries(vod.reader(), emptyMap())
                XtreamApi.parseVodInfo(si)
                XtreamApi.parseSeriesInfo(si, api)
                AccountInfo.parseXtream(si)
                AccountInfo.fromJson(si)
            } catch (t: Throwable) {
                throw AssertionError("JSON caso $case lançou $t\nvod=$vod\nseries=$si", t)
            }
        }
    }

    /**
     * DEFEITO (CRASH): readScalar (XtreamApi) é recursivo em arrays: um campo com milhares de '[' gera
     * StackOverflowError — um Error, que não é pego por forEachObject (só IOException/IllegalState/
     * NumberFormat) nem pelos "catch (e: Exception)" do LibraryRepository/MainViewModel → app fecha.
     * JsonParser.parseString (detalhes/conta) não tem o problema.
     */
    @Test(timeout = 20_000)
    fun xtreamJsonAninhadoNaoEstouraPilha() {
        val api = XtreamApi(XtreamCreds("http://s", "u", "p"))
        val deep = listOf(
            "colchetes" to "[".repeat(200_000),
            "objetos" to "{\"a\":".repeat(100_000),
            "campo-array" to "[{\"stream_id\":\"1\",\"category_id\":\"1\",\"name\":" + "[".repeat(100_000),
            "plot-array" to "{\"info\":{\"plot\":" + "[".repeat(100_000) + "\"x\"" + "]".repeat(100_000) + "}}",
        )
        val bad = ArrayList<String>()
        fun check(label: String, block: () -> Unit) {
            try { block() } catch (t: Throwable) { bad += "$label -> ${t.javaClass.name}" }
        }
        deep.forEach { (name, s) ->
            check("$name/parseCategories") { XtreamApi.parseCategories(s.reader()) }
            check("$name/parseVodStreams") { XtreamApi.parseVodStreams(s.reader(), emptyMap(), api) }
            check("$name/parseSeries") { XtreamApi.parseSeries(s.reader(), emptyMap()) }
            check("$name/parseVodInfo") { XtreamApi.parseVodInfo(s) }
            check("$name/parseSeriesInfo") { XtreamApi.parseSeriesInfo(s, api) }
            check("$name/AccountInfo.parseXtream") { AccountInfo.parseXtream(s) }
        }
        // menor profundidade que já derruba nesta JVM (o ART usa ~1 MB de pilha nas threads de fundo)
        var lo = 100; var hi = 100_000
        while (lo < hi) {
            val mid = (lo + hi) / 2
            val s = "[{\"category_id\":\"1\",\"category_name\":" + "[".repeat(mid)
            val so = try { XtreamApi.parseCategories(s.reader()); false } catch (e: StackOverflowError) { true }
            if (so) hi = mid else lo = mid + 1
        }
        println("[rafael] StackOverflowError a partir de ~$lo níveis de '[' num campo (JVM de teste)")
        assertTrue("JSON aninhado derrubou:\n" + bad.joinToString("\n"), bad.isEmpty())
    }

    @Test(timeout = 60_000)
    fun xtreamCatalogoGrandeEmStreaming() {
        val api = XtreamApi(XtreamCreds("http://s", "u", "p"))
        val json = buildString {
            append('[')
            repeat(150_000) { i ->
                if (i > 0) append(',')
                append("{\"name\":\"Filme $i (20${i % 25 + 10})\",\"stream_id\":\"$i\",\"category_id\":\"${i % 30}\",\"container_extension\":\"mp4\",\"rating\":\"6\"}")
            }
            append(']')
        }
        val t0 = System.currentTimeMillis()
        val list = XtreamApi.parseVodStreams(json.reader(), emptyMap(), api)
        assertEquals(150_000, list.size)
        println("[rafael] 150k filmes em ${System.currentTimeMillis() - t0} ms")
    }

    // ------------------------------------------------------------------ URLs com credenciais

    private val nastyCreds = listOf(
        "user" to "p&ss=1", "us er" to "pa ss", "u#1" to "p#2", "a/b" to "c/d", "q?x" to "y?z", "pct%41" to "100%",
        "plus+" to "a+b", "ação" to "senhaç", "semi;colon" to "x@y:z",
    )

    @Test
    fun urlsDaApiCodificamCredenciais() {
        nastyCreds.forEach { (u, p) ->
            val api = XtreamApi(XtreamCreds("http://srv:8080", u, p))
            val url = api.apiUrl("get_live_streams").toHttpUrl()
            assertEquals("usuário na API ($u)", u, url.queryParameter("username"))
            assertEquals("senha na API ($p)", p, url.queryParameter("password"))
            assertEquals("action", "get_live_streams", url.queryParameter("action"))
            val x = api.xmltvUrl().toHttpUrl()
            assertEquals(u, x.queryParameter("username")); assertEquals(p, x.queryParameter("password"))
            val pl = Playlist("1", "x", PlaylistType.XTREAM, server = "srv:8080", username = u, password = p)
            val m = pl.resolvedUrl().toHttpUrl()
            assertEquals(u, m.queryParameter("username")); assertEquals(p, m.queryParameter("password"))
            assertEquals("m3u_plus", m.queryParameter("type"))
        }
    }

    /**
     * DEFEITO: movieUrl/episodeUrl colocam usuário e senha CRUS no caminho
     * ("$base/movie/$user/$pass/$id.ext"). '#', '?', '/', '%', espaço quebram o link: o filme/episódio
     * não toca (o servidor recebe outro caminho) e, com '#', a senha vira fragmento.
     */
    @Test
    fun urlsDeFilmeEEpisodioCodificamCredenciais() {
        val bad = ArrayList<String>()
        nastyCreds.forEach { (u, p) ->
            val api = XtreamApi(XtreamCreds("http://srv:8080", u, p))
            listOf("movie" to api.movieUrl("77", "mkv"), "series" to api.episodeUrl("88", "mp4")).forEach { (kind, raw) ->
                val url = raw.toHttpUrlOrNull()
                val segs = url?.pathSegments.orEmpty()
                val ok = url != null && url.fragment == null && url.query == null && segs.size == 4 &&
                    segs.subList(0, 3) == listOf(kind, u, p) && segs[3].startsWith(if (kind == "movie") "77." else "88.")
                if (!ok) bad += "$kind user='$u' pass='$p' -> $raw  (segmentos=$segs, query=${url?.query}, fragmento=${url?.fragment})"
            }
        }
        assertTrue("links de filme/episódio quebrados:\n" + bad.joinToString("\n"), bad.isEmpty())
    }

    /** Extensão/ID vindos do painel também vão crus para o caminho (painel malicioso/defeituoso). */
    @Test
    fun extensaoDoPainelNaoInjetaNoLink() {
        val api = XtreamApi(XtreamCreds("http://srv", "u", "p"))
        val raw = api.movieUrl("5", "mp4?token=x#frag")
        val url = raw.toHttpUrl()
        assertTrue("extensão do painel injetou query/fragmento: $raw", url.query == null && url.fragment == null)
    }

    /**
     * DEFEITO: credenciais descobertas pelos links dos canais (fromChannels) ficam com %XX crus e depois
     * são codificadas de novo em apiUrl ("%40" → "%2540"): o painel recebe "us%40er" e recusa o login.
     * fromUrl (link get.php) decodifica — os dois caminhos são inconsistentes.
     */
    @Test
    fun credenciaisDosLinksDosCanaisSaoDecodificadas() {
        val chans = (1..5).map { Channel("C$it", "http://h:8080/live/us%40er/p%23ss/$it.ts") }
        val c = XtreamCreds.fromChannels(chans)
        assertNotNull(c)
        val q = XtreamApi(c!!).apiUrl("get_vod_streams").toHttpUrl()
        assertEquals("usuário enviado ao painel", "us@er", q.queryParameter("username"))
        assertEquals("senha enviada ao painel", "p#ss", q.queryParameter("password"))
    }

    @Test(timeout = 30_000)
    fun urlsFuzzNuncaLancam() {
        val r = Random(99L)
        val parts = listOf("http://", "https://", "h", ":8080", ":99999", ":", "/", "get.php", "player_api.php", "xmltv.php",
            "?", "&", "username=", "password=", "%", "%2", "%zz", "#", "@", "[", "]", " ", "ç", "..", "live", "1.ts")
        repeat(10_000) {
            val s = buildString { repeat(r.nextInt(14)) { append(parts[r.nextInt(parts.size)]) } }
            try {
                XtreamCreds.fromUrl(s)
                Playlist("1", "x", PlaylistType.URL, url = s).derivedXmltvUrl()
                Playlist("1", "x", PlaylistType.XTREAM, server = s, username = "u", password = "p").resolvedUrl()
                Playlist.normalizeServer(s)
                StreamFactory.candidatesFor(s)
                M3uParser.splitUrl(s + "|User-Agent=" + s)
                XtreamCreds.fromChannels(listOf(Channel("a", s), Channel("b", s), Channel("c", s)))
            } catch (t: Throwable) {
                throw AssertionError("URL '$s' lançou $t", t)
            }
        }
    }

    // ------------------------------------------------------------------ Trailer (vai para dentro do HTML do WebView)

    @Test
    fun trailerIdNuncaDeixaPassarTextoArbitrario() {
        val r = Random(3L)
        val alphabet = "abcXYZ019_-'\"<>/\\;:(){}=?&#% vV"
        val safe = Regex("^[A-Za-z0-9_-]{11}$")
        repeat(20_000) {
            val s = buildString { repeat(r.nextInt(30)) { append(alphabet[r.nextInt(alphabet.length)]) } }
            val id = Trailer.youtubeId(s)
            if (id != null) assertTrue("id inseguro '$id' de '$s'", safe.matches(id))
        }
        assertEquals(null, Trailer.youtubeId("x');alert(1);//"))
    }

    // ------------------------------------------------------------------ PIN

    @Test
    fun pinHashEVerificacao() {
        val h = Pin.hash("1234")
        assertTrue(Pin.verify("1234", h))
        assertFalse(Pin.verify("1235", h))
        assertFalse(Pin.verify("", h))
        assertTrue("sal aleatório", Pin.hash("1234") != h)
        listOf(null, "", ":", "abc", "x:y:z", ":" + "f".repeat(64), "z".repeat(100_000)).forEach { assertFalse(Pin.verify("1234", it)) }
        assertTrue(Pin.isValid("1234")); assertFalse(Pin.isValid("12a4")); assertFalse(Pin.isValid("123"))
    }

    // ------------------------------------------------------------------ XMLTV

    private fun xmltv(xml: String, ids: Set<String> = setOf("c1")): XmltvParser.Builder {
        val xpp = KXmlParser()
        xpp.setInput(xml.reader())
        val b = XmltvParser.Builder()
        XmltvParser.parse(xpp, ids, ids.map { EpgData.nameKey(it) }.toSet(), 0, Long.MAX_VALUE, b)
        return b
    }

    private val validXmltv = """<?xml version="1.0" encoding="UTF-8"?>
        |<tv><channel id="c1"><display-name>Canal 1</display-name><icon src="http://i/1.png"/></channel>
        |<programme start="20261130120000 -0300" stop="20261130130000 -0300" channel="c1"><title>Jogo A x B</title>
        |<desc>Ao vivo</desc><category>Futebol</category><live/></programme>
        |<programme start="20261130130000 +0000" stop="20261130140000 +0000" channel="c1"><title>Filme</title></programme></tv>""".trimMargin()

    @Test(timeout = 60_000)
    fun xmltvFuzzNaoLancaErroNemTrava() {
        val r = Random(11L)
        repeat(4_000) { case ->
            val s = mutate(r, validXmltv)
            try {
                runCatching { xmltv(s) }.exceptionOrNull()?.let { e ->
                    // o app trata Exception (EpgRepository.download); Error derrubaria
                    if (e !is Exception) throw e
                }
            } catch (t: Throwable) {
                throw AssertionError("XMLTV caso $case lançou ${t.javaClass.name}\n$s", t)
            }
        }
        val ok = xmltv(validXmltv).build(0)
        assertEquals(2, ok.byId["c1"]?.size)
    }

    @Test(timeout = 20_000)
    fun xmltvXxeNaoLeArquivoLocal() {
        val secret = File.createTempFile("rafael-xxe", ".txt").apply { writeText("SEGREDO-LOCAL-123"); deleteOnExit() }
        val payloads = listOf(
            """<?xml version="1.0"?><!DOCTYPE tv [<!ENTITY xxe SYSTEM "file://${secret.absolutePath}">]>
               <tv><programme start="20261130120000 +0000" stop="20261130130000 +0000" channel="c1"><title>&xxe;</title></programme></tv>""",
            """<?xml version="1.0"?><!DOCTYPE tv SYSTEM "file://${secret.absolutePath}">
               <tv><programme start="20261130120000 +0000" stop="20261130130000 +0000" channel="c1"><title>x</title></programme></tv>""",
            """<?xml version="1.0"?><!DOCTYPE tv [<!ENTITY % p SYSTEM "file://${secret.absolutePath}"> %p;]>
               <tv><programme start="20261130120000 +0000" stop="20261130130000 +0000" channel="c1"><title>y</title></programme></tv>""",
        )
        payloads.forEach { xml ->
            val b = XmltvParser.Builder()
            val res = runCatching {
                val xpp = KXmlParser(); xpp.setInput(xml.reader())
                XmltvParser.parse(xpp, setOf("c1"), emptySet(), 0, Long.MAX_VALUE, b)
            }
            res.exceptionOrNull()?.let { assertTrue("XXE: erro fatal $it", it is Exception) }
            val all = b.byId.values.flatten().joinToString { it.title + "|" + it.desc }
            assertFalse("XXE leu o arquivo local: $all", "SEGREDO" in all)
        }
    }

    @Test(timeout = 20_000)
    fun xmltvBillionLaughsNaoExplode() {
        val sb = StringBuilder("<?xml version=\"1.0\"?><!DOCTYPE tv [<!ENTITY lol \"lol\">")
        for (i in 1..9) sb.append("<!ENTITY lol$i \"").append("&lol${if (i == 1) "" else i - 1};".repeat(10)).append("\">")
        sb.append("]><tv><programme start=\"20261130120000 +0000\" stop=\"20261130130000 +0000\" channel=\"c1\"><title>&lol9;</title></programme></tv>")
        val b = XmltvParser.Builder()
        val res = runCatching {
            val xpp = KXmlParser(); xpp.setInput(sb.toString().reader())
            XmltvParser.parse(xpp, setOf("c1"), emptySet(), 0, Long.MAX_VALUE, b)
        }
        res.exceptionOrNull()?.let { assertTrue("exceção inesperada $it", it is Exception) }
        val maxTitle = b.byId.values.flatten().maxOfOrNull { it.title.length } ?: 0
        assertTrue("entidade expandida para $maxTitle caracteres", maxTitle < 100_000)
    }

    @Test(timeout = 30_000)
    fun xmltvTituloGiganteETempoFuzz() {
        // título de 3 MB num canal pedido: fica inteiro na memória (só a descrição é cortada em 600)
        val big = "T".repeat(3_000_000)
        val b = xmltv("<tv><programme start=\"20261130120000 +0000\" stop=\"20261130130000 +0000\" channel=\"c1\"><title>$big</title></programme></tv>")
        val len = b.byId["c1"]?.firstOrNull()?.title?.length ?: 0
        println("[rafael] título XMLTV guardado com $len caracteres")
        val r = Random(5L)
        repeat(20_000) {
            val s = buildString { repeat(r.nextInt(26)) { append("0123456789 +-:Zx"[r.nextInt(16)]) } }
            try { XmltvParser.parseTime(s) } catch (t: Throwable) { fail("parseTime('$s') lançou $t") }
        }
        // datas impossíveis deveriam ser rejeitadas (-1) — hoje viram um horário qualquer
        println("[rafael] parseTime(mês 13, hora 99) = ${XmltvParser.parseTime("20261399990000 +0000")}")
    }

    /**
     * DEFEITO (guia some): o cache do guia usa DataOutputStream.writeUTF (máx. 65 535 bytes por texto),
     * mas o parser guarda <icon src> / ids / nomes sem limite. Um ícone de 70 KB num canal da lista faz
     * EpgRepository.writeCache lançar UTFDataFormatException: o guia baixado é descartado a cada
     * atualização (fica só o cache antigo ou erro).
     */
    @Test(timeout = 10_000)
    fun xmltvIconeGiganteNaoQuebraCacheDoGuia() {
        val icon = "http://i/" + "a".repeat(70_000)
        val b = xmltv(
            "<tv><channel id=\"c1\"><display-name>C1</display-name><icon src=\"$icon\"/></channel>" +
                "<programme start=\"20261130120000 +0000\" stop=\"20261130130000 +0000\" channel=\"c1\"><title>x</title></programme></tv>"
        )
        val data = b.build(0)
        // mesmos campos e mesma ordem de EpgRepository.writeCache
        val err = runCatching {
            java.io.DataOutputStream(java.io.ByteArrayOutputStream()).use { o ->
                data.byId.forEach { (id, list) -> o.writeUTF(id); list.forEach { p -> o.writeUTF(p.title.take(300)); o.writeUTF(p.desc.orEmpty()) } }
                data.nameIndex.forEach { (k, v) -> o.writeUTF(k); o.writeUTF(v) }
                data.icons.forEach { (k, v) -> o.writeUTF(k); o.writeUTF(v) }
            }
        }.exceptionOrNull()
        assertTrue("gravação do cache do guia falha: $err", err == null)
    }

    /**
     * User-Agent digitado pelo usuário na lista (campo livre) com acento: o OkHttp recusa o cabeçalho
     * (PlaylistRepository.fetch / XtreamApi.request / EpgRepository) → a lista não carrega e a mensagem
     * crua do OkHttp aparece na tela (ErrorText devolve e.message).
     */
    @Test
    fun userAgentDigitadoComAcentoQuebraRequisicao() {
        val ua = "Meu Player Ação"
        // (ajustado pelo agente principal: o teste passa a usar o saneamento que o app aplica antes do OkHttp)
        val err = runCatching { okhttp3.Request.Builder().url("http://h/get.php").header("User-Agent", com.iptv.player4k.util.HeaderText.value(ua)).build() }.exceptionOrNull()
        println("[rafael] UA com acento -> $err")
        assertTrue("o app não saneia o User-Agent antes de usar: $err", err == null)
    }

    /** Custo de EpgData.nameKey: chamado sem cache em EpgData.logo(), inclusive no onDraw da grade do guia. */
    @Test
    fun nameKeyCustoMedio() {
        val names = (0 until 2_000).map { "BR: Canal Esporte $it FHD [H265] ᴴᴰ (Alt)" }
        names.forEach { EpgData.nameKey(it) } // aquece
        val t0 = System.nanoTime()
        repeat(5) { names.forEach { EpgData.nameKey(it) } }
        val us = (System.nanoTime() - t0) / 1_000.0 / (5 * names.size)
        println("[rafael] nameKey médio = ${"%.1f".format(us)} µs por chamada (JVM do PC)")
    }
}
