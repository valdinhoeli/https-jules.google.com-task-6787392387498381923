package com.iptv.player4k

import com.iptv.player4k.data.YouTube
import com.iptv.player4k.data.YouTubeCatalog
import com.iptv.player4k.data.YouTube.Embed
import com.iptv.player4k.data.YouTube.Target
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Canais do YouTube: links colados pelo usuário e o que vai para o player oficial. */
class YouTubeTest {
    private val cnn = "UCvdwhh_fDyWccR42-rReZLw"

    @Test
    fun entendeLinksDeCanal() {
        assertEquals(Target.ChannelId(cnn), YouTube.parse("https://www.youtube.com/channel/$cnn"))
        assertEquals(Target.ChannelId(cnn), YouTube.parse("youtube.com/channel/$cnn/live"))
        assertEquals(Target.ChannelId(cnn), YouTube.parse(cnn))
        assertEquals(Target.Page("/@CNNbrasil"), YouTube.parse("https://m.youtube.com/@CNNbrasil/live"))
        assertEquals(Target.Page("/@CNNbrasil"), YouTube.parse("@CNNbrasil"))
        assertEquals(Target.Page("/c/recordnews"), YouTube.parse("https://www.youtube.com/c/recordnews"))
    }

    @Test
    fun entendeLinksDeTransmissao() {
        val v = Target.Video("4t4AQ15yj1M")
        assertEquals(v, YouTube.parse("https://www.youtube.com/watch?v=4t4AQ15yj1M"))
        assertEquals(v, YouTube.parse("https://youtu.be/4t4AQ15yj1M?si=abc"))
        assertEquals(v, YouTube.parse("https://www.youtube.com/live/4t4AQ15yj1M?feature=share"))
        assertEquals(v, YouTube.parse("4t4AQ15yj1M"))
    }

    @Test
    fun recusaOQueNaoEYoutube() {
        assertNull(YouTube.parse(""))
        assertNull(YouTube.parse("https://example.com/watch?v=4t4AQ15yj1M"))
        assertNull(YouTube.parse("https://www.youtube.com/channel/nao-e-id"))
        assertNull(YouTube.parse("javascript:alert(1)"))
        assertFalse(YouTube.isYoutube("http://servidor.tv:8080/live/u/p/1.ts"))
        assertTrue(YouTube.isYoutube("https://www.youtube.com/channel/$cnn/live"))
    }

    @Test
    fun canalTocaAPlaylistAoVivo() {
        // a playlist "UULV" + id sem o "UC" tem a transmissão atual como primeiro vídeo
        assertEquals(Embed.Playlist("UULVvdwhh_fDyWccR42-rReZLw"), YouTube.embedOf(YouTube.urlOf(Target.ChannelId(cnn))))
        assertEquals(Embed.Video("4t4AQ15yj1M"), YouTube.embedOf("https://www.youtube.com/watch?v=4t4AQ15yj1M"))
        // @nome precisa descobrir o id do canal antes
        assertNull(YouTube.embedOf("https://www.youtube.com/@CNNbrasil/live"))
    }

    @Test
    fun lePaginaDoCanal() {
        val html = """<html><meta property="og:title" content="Jornal &amp; Cia"><meta property="og:image" content="https://yt3.ggpht.com/abc=s900">
            ..."externalId":"$cnn","other":1"""
        val info = YouTube.parsePage(html)!!
        assertEquals(cnn, info.channelId)
        assertEquals("Jornal & Cia", info.title)
        assertEquals("https://yt3.ggpht.com/abc=s900", info.image)
        assertNull(YouTube.parsePage("<html>sem canal</html>"))
    }

    @Test
    fun guardaEVoltaALista() {
        val list = listOf(YouTube.Entry("CNN Brasil", YouTube.urlOf(Target.ChannelId(cnn)), "https://yt3.ggpht.com/x"),
            YouTube.Entry("Live", "https://www.youtube.com/watch?v=4t4AQ15yj1M"))
        val back = YouTube.fromJson(YouTube.toJson(list))
        assertEquals(list.map { it.name to it.url }, back.map { it.name to it.url })
        assertEquals("https://yt3.ggpht.com/x", back[0].logo)
        assertNull(back[1].logo)
        // entrada adulterada (não YouTube) é descartada
        assertTrue(YouTube.fromJson("""[{"n":"x","u":"http://mal.com/a.ts"}]""").isEmpty())
        val ch = YouTube.toChannels(back)
        // CNN Brasil está no catálogo (Notícias); a live avulsa fica no grupo "YouTube"
        assertEquals(listOf("YouTube · Notícias", "YouTube"), ch.map { it.group })
        assertTrue(ch.all { YouTube.isYoutubeGroup(it.group) })
        // categoria escolhida ao adicionar é guardada
        val c = YouTube.fromJson(YouTube.toJson(listOf(YouTube.Entry("X", "https://www.youtube.com/watch?v=4t4AQ15yj1M", null, "travel"))))
        assertEquals("YouTube · Viagem e natureza", YouTube.groupOf(c.single()))
    }

    @Test
    fun catalogoPorCategoria() {
        val items = YouTubeCatalog.ITEMS
        assertTrue(items.size >= 60)
        assertEquals(items.size, items.map { it.channelId }.toSet().size) // sem repetidos
        YouTubeCatalog.Category.entries.forEach { c -> assertTrue(c.label, YouTubeCatalog.of(c).size >= 8) }
        items.forEach {
            assertEquals(it.name, Target.ChannelId(it.channelId), YouTube.parse(it.url))
            assertEquals(it.category, YouTubeCatalog.categoryOf(it.toEntry()))
        }
        // canais salvos antes das categorias (sem "c") ganham a categoria do catálogo
        assertEquals(YouTubeCatalog.Category.CULTURE,
            YouTubeCatalog.categoryOf(YouTube.Entry("Lofi Girl", "https://www.youtube.com/channel/UCSJ4gkVC6NrvII8umztf0Ow/live")))
        assertEquals(9, YouTube.SUGGESTED.size)
    }

    @Test
    fun sugeridosSaoCanaisValidos() {
        assertTrue(YouTube.SUGGESTED.size >= 5)
        YouTube.SUGGESTED.forEach { assertTrue(it.name, YouTube.embedOf(it.url) is Embed.Playlist) }
    }

    @Test
    fun transmissaoNoArAgora() {
        // aparelho comum: /live redireciona para o vídeo da live
        assertEquals("aKSaxkxGNkw", YouTube.parseLivePage(
            """<link rel="canonical" href="https://www.youtube.com/watch?v=aKSaxkxGNkw">"videoDetails":{"videoId":"aKSaxkxGNkw","isLiveContent":true}"""))
        // sem o link canônico: só o vídeo principal (videoDetails), nunca uma recomendação qualquer
        assertEquals("aKSaxkxGNkw", YouTube.parseLivePage(""""isLive":true ... "videoDetails":{"videoId":"aKSaxkxGNkw","x":1}"""))
        assertNull(YouTube.parseLivePage(""""isLive":true ... "videoId":"recomendado"""))
        // versão m.youtube.com (aspas escapadas)
        assertEquals("aKSaxkxGNkw", YouTube.parseLivePage(YouTube.decodeMobile(
            """\x22isLive\x22:true \x22videoDetails\x22:{\x22videoId\x22:\x22aKSaxkxGNkw\x22}""")))
        // live só agendada: usa a playlist do canal
        assertNull(YouTube.parseLivePage(
            """<link rel="canonical" href="https://www.youtube.com/watch?v=XpzkMfuppsg">"videoDetails":{"videoId":"XpzkMfuppsg","isUpcoming":true}"""))
        // canal fora do ar
        assertNull(YouTube.parseLivePage("""<link rel="canonical" href="https://www.youtube.com/channel/$cnn/live">"videoId":"abcdefghijk""""))
    }
}
