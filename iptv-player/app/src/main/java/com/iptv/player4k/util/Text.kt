package com.iptv.player4k.util

import java.text.Normalizer

object Text {
    private val marks = Regex("\\p{Mn}+")

    /** Versão de referência (lenta): decompõe, tira os acentos e põe em minúsculas. */
    fun normalizeSlow(s: String): String =
        marks.replace(Normalizer.normalize(s, Normalizer.Form.NFD), "").lowercase()

    /** caractere (até U+2FFF) -> ele sem acento; preenchida aos poucos */
    private val table = arrayOfNulls<String>(TABLE)

    private fun stripped(ch: Char): String {
        if (ch.code < TABLE) table[ch.code]?.let { return it }
        val r = marks.replace(Normalizer.normalize(ch.toString(), Normalizer.Form.NFD), "")
        if (ch.code < TABLE) table[ch.code] = r
        return r
    }

    /**
     * Minúsculas e sem acentos, para busca. Mesmo resultado de [normalizeSlow], mas muito mais rápido:
     * é chamada para cada canal, filme e série ao abrir o app (listas com dezenas de milhares de itens).
     */
    fun normalize(s: String): String {
        var i = 0
        while (i < s.length && s[i].code < 0x80) i++
        if (i == s.length) return s.lowercase()
        val sb = StringBuilder(s.length)
        sb.append(s, 0, i)
        while (i < s.length) {
            val ch = s[i]
            when {
                ch.code < 0x80 -> sb.append(ch)
                ch.isSurrogate() -> return normalizeSlow(s)
                else -> sb.append(stripped(ch))
            }
            i++
        }
        return sb.toString().lowercase()
    }

    private const val TABLE = 0x3000
}
