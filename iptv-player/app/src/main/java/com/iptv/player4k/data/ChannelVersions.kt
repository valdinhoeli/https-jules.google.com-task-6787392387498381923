package com.iptv.player4k.data

import com.iptv.player4k.epg.EpgData

/**
 * O mesmo canal em qualidades diferentes na lista ("Globo SP SD", "Globo SP HD", "BR: Globo SP FHD [H265]").
 * O player usa isto para tocar a melhor versão que o aparelho aguenta e voltar para a outra se falhar.
 */
object ChannelVersions {
    /** "+1", "+2": canal com horário atrasado — é outro canal, não outra versão */
    private val timeshift = Regex("""(?<![0-9])\+\s?[1-9](?![0-9])""")

    /** Chave do canal sem qualidade/codec/prefixo de país ("" = nome curto demais para comparar). */
    fun key(name: String): String {
        val k = EpgData.nameKey(name)
        if (k.length < 3) return ""
        return if (timeshift.containsMatchIn(name)) "$k+1" else k
    }

    private val hevc = Regex("""(?i)(?<![a-z0-9])(h\.?265|hevc|x265)(?![a-z0-9])""")

    /** Versão marcada como H.265/HEVC no nome (nem todo aparelho mostra a imagem). */
    fun isHevc(name: String): Boolean = hevc.containsMatchIn(name)

    /** Nota da qualidade (maior = melhor). 4K só vale quando o aparelho e a tela aguentam. */
    fun rank(tag: QualityTag?, uhdOk: Boolean): Int = when (tag) {
        QualityTag.UHD -> if (uhdOk) 5 else 0
        QualityTag.FHD -> 4
        QualityTag.HD -> 3
        null -> 2 // sem marca no nome: costuma ser HD, mas não dá para saber
        QualityTag.SD -> 1
    }

    /** Canais ao vivo agrupados pela chave (só chaves com 2+ versões). */
    class Index(val source: List<Channel>, internal val byKey: Map<String, List<Channel>>)

    @Volatile private var cached: Index? = null

    /** Versões que não abriram nesta execução do app (não são tentadas de novo sozinhas). */
    val failed: MutableSet<String> = java.util.Collections.synchronizedSet(HashSet())

    /**
     * Canal FHD/4K que travava seguido (servidor lento na qualidade alta) → versão de baixo que
     * passou a tocar e quando (elapsedRealtime). O player usa a troca por algumas horas.
     */
    val slowDown: MutableMap<String, Pair<Channel, Long>> = java.util.Collections.synchronizedMap(HashMap())

    /** Índice da lista (refeito só quando a lista muda). Pode levar alguns décimos em listas enormes: chame fora da tela. */
    fun indexOf(all: List<Channel>): Index {
        cached?.let { if (it.source === all) return it }
        val map = HashMap<String, MutableList<Channel>>()
        for (c in all) {
            if (c.kind != ContentKind.LIVE || YouTube.isYoutube(c.url)) continue
            val k = key(c.name)
            if (k.isNotEmpty()) map.getOrPut(k) { ArrayList(2) }.add(c)
        }
        val idx = Index(all, map.filterValues { v -> v.distinctBy { it.url }.size > 1 })
        cached = idx
        return idx
    }

    /** Pronto para uso sem calcular (null = ainda não indexado). */
    fun readyIndex(all: List<Channel>): Index? = cached?.takeIf { it.source === all }

    /** Todas as versões do canal (ele incluído), da melhor para a pior; empate mantém [ch] na frente. */
    fun versionsOf(ch: Channel, idx: Index, uhdOk: Boolean): List<Channel> {
        if (ch.kind != ContentKind.LIVE) return listOf(ch)
        val k = key(ch.name)
        val same = idx.byKey[k] ?: return listOf(ch)
        return (listOf(ch) + same).distinctBy { it.url }.sortedByDescending { rank(it.qualityTag, uhdOk) }
    }

    /**
     * Versões melhores que [ch] (a melhor primeiro), sem as que já falharam. Vazio = a própria é a melhor.
     * [keepUhd]: o aparelho decodifica 4K — quem escolheu a versão 4K continua nela mesmo com tela Full HD.
     */
    fun betterThan(
        ch: Channel, idx: Index, uhdOk: Boolean, failed: Set<String> = emptySet(), keepUhd: Boolean = uhdOk,
        hevcOk: Boolean = true,
    ): List<Channel> {
        if (keepUhd && ch.qualityTag == QualityTag.UHD) return emptyList()
        val mine = rank(ch.qualityTag, uhdOk)
        return versionsOf(ch, idx, uhdOk)
            .filter { it.url != ch.url && it.url !in failed && rank(it.qualityTag, uhdOk) > mine && (hevcOk || !isHevc(it.name)) }
            // mesma qualidade: H.264 antes de H.265 (abre em mais aparelhos)
            .sortedWith(compareByDescending<Channel> { rank(it.qualityTag, uhdOk) }.thenBy { isHevc(it.name) })
    }
}
