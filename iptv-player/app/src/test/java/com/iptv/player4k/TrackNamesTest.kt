package com.iptv.player4k

import com.iptv.player4k.player.PlayerPrefs
import com.iptv.player4k.util.TrackNames
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Nomes de áudio/legenda em português do Brasil e leitura de legendas .srt brasileiras. */
class TrackNamesTest {

    @Test
    fun nomesDosIdiomasEmPortugues() {
        assertEquals("Português (Brasil)", TrackNames.languageName("pt-BR"))
        assertEquals("Português (Brasil)", TrackNames.languageName("PT_br"))
        assertEquals("Português (Brasil)", TrackNames.languageName("pob")) // código de legendas BR
        assertEquals("Português (Portugal)", TrackNames.languageName("pt-PT"))
        assertEquals("Português", TrackNames.languageName("por"))
        assertEquals("Português", TrackNames.languageName("pt"))
        assertEquals("Inglês", TrackNames.languageName("eng"))
        assertEquals("Inglês", TrackNames.languageName("en"))
        assertEquals("Espanhol (América Latina)", TrackNames.languageName("es-419"))
        assertEquals("Espanhol", TrackNames.languageName("spa"))
        assertEquals("Japonês", TrackNames.languageName("jpn"))
    }

    @Test
    fun semIdiomaNaoInventaNome() {
        listOf(null, "", "  ", "und", "UND", "mis", "zxx").forEach { assertNull("'$it'", TrackNames.languageName(it)) }
        assertEquals("Áudio 2", TrackNames.trackName(null, null, 1, "Áudio"))
        assertEquals("Português - Dublagem Clássica", TrackNames.trackName("por", "Dublagem Clássica", 0, "Áudio"))
        // rótulo igual ao idioma não repete
        assertEquals("Inglês", TrackNames.trackName("en", "Inglês", 0, "Áudio"))
    }

    @Test
    fun reconhecePortugues() {
        listOf("pt", "pt-BR", "por", "pob", "PT_PT").forEach { assertTrue(it, TrackNames.isPortuguese(it)) }
        listOf(null, "en", "es", "und", "pl").forEach { assertFalse("$it", TrackNames.isPortuguese(it)) }
    }

    @Test
    fun legendaWindows1252ViraUtf8SemEstragarAcentos() {
        val texto = "1\n00:00:01,000 --> 00:00:02,000\nAção, coração e pão!\n"
        val cp1252 = texto.toByteArray(charset("windows-1252"))
        assertEquals(texto, String(TrackNames.subtitleToUtf8(cp1252), Charsets.UTF_8))
        // já em UTF-8: fica igual
        val utf8 = texto.toByteArray(Charsets.UTF_8)
        assertArrayEquals(utf8, TrackNames.subtitleToUtf8(utf8))
        // marca BOM some; UTF-16 com marca é convertido
        val bom = byteArrayOf(0xEF.toByte(), 0xBB.toByte(), 0xBF.toByte()) + utf8
        assertEquals(texto, String(TrackNames.subtitleToUtf8(bom), Charsets.UTF_8))
        val u16 = byteArrayOf(0xFF.toByte(), 0xFE.toByte()) + texto.toByteArray(Charsets.UTF_16LE)
        assertEquals(texto, String(TrackNames.subtitleToUtf8(u16), Charsets.UTF_8))
        assertEquals(0, TrackNames.subtitleToUtf8(ByteArray(0)).size)
    }

    @Test
    fun tipoDaLegenda() {
        assertEquals("application/x-subrip", TrackNames.subtitleMime("filme.srt", "1\n00:00"))
        assertEquals("text/vtt", TrackNames.subtitleMime("filme.vtt", ""))
        assertEquals("text/vtt", TrackNames.subtitleMime(null, "WEBVTT\n\n00:01"))
        assertEquals("text/x-ssa", TrackNames.subtitleMime("a.ass", ""))
        assertEquals("application/ttml+xml", TrackNames.subtitleMime("a.ttml", ""))
        assertEquals("application/x-subrip", TrackNames.subtitleMime(null, "qualquer coisa"))
    }

    @Test
    fun audioPreferido() {
        assertArrayEquals(arrayOf("pt-BR", "pt"), PlayerPrefs.audioLanguages("pt"))
        assertArrayEquals(emptyArray<String>(), PlayerPrefs.audioLanguages("orig"))
        assertArrayEquals(arrayOf("en"), PlayerPrefs.audioLanguages("en"))
    }
}
