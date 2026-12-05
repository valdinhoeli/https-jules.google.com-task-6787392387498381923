package com.iptv.player4k

import com.iptv.player4k.data.PhoneForm
import com.iptv.player4k.data.PhoneLinkServer
import com.iptv.player4k.data.PlaylistType
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Lista enviada pelo celular (QR code). */
class PhoneFormTest {
    @Test
    fun leFormularioComAcentoEspacoESimbolos() {
        val f = PhoneForm.parse("type=url&name=Minha+Lista+%C3%A9&url=http%3A%2F%2Fsrv.tv%3A8080%2Fget.php%3Fu%3D1%26p%3D2&name=outra")
        assertEquals("Minha Lista é", f["name"])
        assertEquals("http://srv.tv:8080/get.php?u=1&p=2", f["url"])
    }

    @Test
    fun linkM3u() {
        val r = PhoneForm.toPlaylist(PhoneForm.parse("type=url&name=&url=+http%3A%2F%2Fsrv.tv%2Flista.m3u+"), "id1")
        val p = (r as PhoneForm.Result.Ok).playlist
        assertEquals(PlaylistType.URL, p.type)
        assertEquals("http://srv.tv/lista.m3u", p.url)
        assertEquals("srv.tv", p.name)
        assertEquals("id1", p.id)
    }

    @Test
    fun xtream() {
        val r = PhoneForm.toPlaylist(PhoneForm.parse("type=xtream&server=srv.tv%3A80&user=joao&pass=s%26nha&output=m3u8&epg=http%3A%2F%2Fg.tv%2Fe.xml"), "x")
        val p = (r as PhoneForm.Result.Ok).playlist
        assertEquals(PlaylistType.XTREAM, p.type)
        assertEquals("joao", p.username)
        assertEquals("s&nha", p.password)
        assertEquals("m3u8", p.output)
        assertEquals("http://g.tv/e.xml", p.epgUrl)
    }

    @Test
    fun recusaDadosIncompletosOuLinkRuim() {
        assertTrue(PhoneForm.toPlaylist(PhoneForm.parse("type=xtream&server=srv&user=a"), "x") is PhoneForm.Result.Error)
        assertTrue(PhoneForm.toPlaylist(PhoneForm.parse("type=url&url=javascript%3Aalert(1)"), "x") is PhoneForm.Result.Error)
        assertTrue(PhoneForm.toPlaylist(PhoneForm.parse("type=url&url=ftp%3A%2F%2Fx"), "x") is PhoneForm.Result.Error)
    }

    @Test
    fun paginaEscapaNomeECodigoEAleatorio() {
        assertFalse(PhoneForm.page("<b>TV</b>").contains("<b>TV</b>"))
        val a = PhoneLinkServer.randomToken()
        assertEquals(8, a.length)
        assertTrue(a != PhoneLinkServer.randomToken())
    }
}
