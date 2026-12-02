package com.iptv.player4k.util

import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.CodingErrorAction
import java.util.Locale

/**
 * Nomes de faixas de áudio e legenda sempre em português do Brasil (muitas TV Box vêm com o
 * sistema em inglês e mostravam "Portuguese", "English"…), e utilidades de legenda.
 */
object TrackNames {
    private val PT_BR = Locale("pt", "BR")

    /** códigos de 3 letras (ISO 639-2) usados em MKV/TS → 2 letras */
    private val three = mapOf(
        "por" to "pt", "eng" to "en", "spa" to "es", "fre" to "fr", "fra" to "fr", "ger" to "de", "deu" to "de",
        "ita" to "it", "jpn" to "ja", "kor" to "ko", "chi" to "zh", "zho" to "zh", "rus" to "ru", "ara" to "ar",
        "hin" to "hi", "tur" to "tr", "pol" to "pl", "dut" to "nl", "nld" to "nl", "heb" to "he", "gre" to "el",
        "ell" to "el", "swe" to "sv", "dan" to "da", "nor" to "no", "fin" to "fi", "cze" to "cs", "ces" to "cs",
        "hun" to "hu", "rum" to "ro", "ron" to "ro", "tha" to "th", "vie" to "vi", "ind" to "id", "ukr" to "uk",
    )

    /** "pt-BR", "por", "PT_br", "pob" → tag normalizada ("pt-BR"); null para vazio/"und". */
    fun normalize(tag: String?): String? {
        var t = tag?.trim()?.replace('_', '-')?.takeIf { it.isNotEmpty() } ?: return null
        val low = t.lowercase(Locale.ROOT)
        if (low == "und" || low == "mis" || low == "zxx" || low == "unknown") return null
        if (low == "pob" || low == "pb") return "pt-BR" // código usado por legendas brasileiras
        val parts = t.split('-')
        val lang = parts[0].lowercase(Locale.ROOT).let { three[it] ?: it }
        val rest = parts.drop(1).joinToString("-")
        t = if (rest.isEmpty()) lang else "$lang-$rest"
        return t
    }

    /** Português (pt, pt-BR, por, pob…). */
    fun isPortuguese(tag: String?): Boolean = normalize(tag)?.substringBefore('-') == "pt"

    /** "pt-BR" → "Português (Brasil)", "en" → "Inglês", "es-419" → "Espanhol (América Latina)". */
    fun languageName(tag: String?): String? {
        val t = normalize(tag) ?: return null
        val loc = Locale.forLanguageTag(t)
        val lang = loc.getDisplayLanguage(PT_BR).takeIf { it.isNotBlank() && !it.equals(loc.language, true) }
            ?: return t
        val region = when (loc.country.uppercase(Locale.ROOT)) {
            "" -> null
            "419" -> "América Latina"
            else -> loc.getDisplayCountry(PT_BR).takeIf { it.isNotBlank() }
        }
        val name = lang.replaceFirstChar { it.titlecase(PT_BR) }
        return if (region != null) "$name ($region)" else name
    }

    /** Rótulo de uma faixa: idioma em português + o nome que o servidor deu (se diferente). */
    fun trackName(languageTag: String?, label: String?, index: Int, kind: String): String {
        val name = languageName(languageTag)
        val lbl = label?.trim()?.takeIf { it.isNotEmpty() && !it.equals(name, true) && !it.equals(languageTag, true) }
        return listOfNotNull(name, lbl).joinToString(" - ").ifEmpty { "$kind ${index + 1}" }
    }

    // ---------------- arquivo de legenda ----------------

    /**
     * Legendas .srt brasileiras antigas vêm em Windows-1252/ISO-8859-1: lidas como UTF-8, os
     * acentos viram "Ã§". Devolve sempre UTF-8 (sem BOM).
     */
    fun subtitleToUtf8(bytes: ByteArray): ByteArray {
        var b = bytes
        if (b.size >= 3 && b[0] == 0xEF.toByte() && b[1] == 0xBB.toByte() && b[2] == 0xBF.toByte()) b = b.copyOfRange(3, b.size)
        // UTF-16 com marca (alguns editores do Windows)
        if (b.size >= 2 && b[0] == 0xFF.toByte() && b[1] == 0xFE.toByte()) return String(b, 2, b.size - 2, Charsets.UTF_16LE).toByteArray(Charsets.UTF_8)
        if (b.size >= 2 && b[0] == 0xFE.toByte() && b[1] == 0xFF.toByte()) return String(b, 2, b.size - 2, Charsets.UTF_16BE).toByteArray(Charsets.UTF_8)
        val utf8 = Charsets.UTF_8.newDecoder()
            .onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT)
        return try {
            utf8.decode(ByteBuffer.wrap(b))
            b
        } catch (e: CharacterCodingException) {
            String(b, charset("windows-1252")).toByteArray(Charsets.UTF_8)
        }
    }

    /** Tipo da legenda pelo nome/conteúdo (.srt, .vtt, .ass/.ssa, .ttml). */
    fun subtitleMime(fileName: String?, head: String): String {
        val n = fileName.orEmpty().lowercase(Locale.ROOT)
        return when {
            n.endsWith(".vtt") || head.trimStart().startsWith("WEBVTT") -> "text/vtt"
            n.endsWith(".ass") || n.endsWith(".ssa") || head.contains("[Script Info]") -> "text/x-ssa"
            n.endsWith(".ttml") || n.endsWith(".dfxp") || n.endsWith(".xml") -> "application/ttml+xml"
            else -> "application/x-subrip"
        }
    }
}
