package com.iptv.player4k.data

/**
 * De quanto em quanto tempo a lista (e o catálogo de filmes/séries) é baixada de novo sozinha.
 * Fora desse prazo o app abre direto com o que já está salvo no aparelho, sem baixar nada.
 * Código puro (sem Android) para poder ser testado.
 */
object AutoRefresh {
    /** nunca sozinha: só no botão "Atualizar lista" */
    const val MANUAL = -1
    /** toda vez que o app abrir (em segundo plano) */
    const val ON_OPEN = 0
    const val DEFAULT = 3
    /** opções do Ajuste, em dias */
    val OPTIONS = listOf(ON_OPEN, 1, 3, 5, 7, 15, 30, MANUAL)
    const val DAY_MS = 24 * 60 * 60 * 1000L

    /** Valor salvo fora da lista de opções (versão antiga, arquivo mexido): volta ao padrão. */
    fun normalize(days: Int) = if (days in OPTIONS) days else DEFAULT

    /** Idade máxima aceita para o que está salvo (Long.MAX_VALUE = nunca vence). */
    fun maxAgeMs(days: Int): Long = when (val d = normalize(days)) {
        MANUAL -> Long.MAX_VALUE
        ON_OPEN -> 0L
        else -> d * DAY_MS
    }

    /** O que foi baixado em [last] já venceu? Relógio voltado para trás conta como vencido. */
    fun isDue(last: Long, now: Long, days: Int): Boolean {
        val max = maxAgeMs(days)
        if (max == Long.MAX_VALUE) return false
        if (last <= 0L || now < last) return true
        return now - last >= max
    }

    /** Quando vence (para mostrar nos Ajustes); null = manual. */
    fun nextAt(last: Long, days: Int): Long? {
        val max = maxAgeMs(days)
        return if (max == Long.MAX_VALUE) null else last + max
    }
}
