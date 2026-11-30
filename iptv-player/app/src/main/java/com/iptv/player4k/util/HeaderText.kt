package com.iptv.player4k.util

import java.text.Normalizer

/**
 * Cabeçalhos HTTP vindos de fora (lista M3U, User-Agent digitado): o OkHttp recusa acento,
 * controle ou espaço no nome e lança erro — o canal/lista não carregaria. Aqui eles são saneados.
 */
object HeaderText {
    private val nameRe = Regex("^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,64}$")
    private val marks = Regex("\\p{Mn}+")

    fun isValidName(name: String): Boolean = nameRe.matches(name)

    /** Tira acentos ("Navegação" -> "Navegacao") e qualquer caractere fora de ASCII visível. */
    fun value(v: String): String {
        val plain = marks.replace(Normalizer.normalize(v, Normalizer.Form.NFD), "")
        val sb = StringBuilder(minOf(plain.length, 512))
        for (c in plain) {
            if (sb.length >= 512) break
            if (c == '\t' || c in ' '..'~') sb.append(c)
        }
        return sb.toString().trim()
    }

    /** Mapa pronto para o OkHttp: nomes inválidos saem, valores são saneados, vazios saem. */
    fun clean(h: Map<String, String>): Map<String, String> {
        if (h.isEmpty()) return h
        val out = HashMap<String, String>(h.size)
        h.forEach { (k, v) -> if (isValidName(k)) value(v).takeIf { it.isNotEmpty() }?.let { out[k] = it } }
        return out
    }
}
