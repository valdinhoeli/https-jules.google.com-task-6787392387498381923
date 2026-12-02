package com.iptv.player4k.player

/** Legendas abertas do aparelho durante esta execução do app (vale para voltar ao mesmo filme/episódio). */
object SubtitleMemory {
    val files: MutableMap<String, Pair<android.net.Uri, String>> = java.util.concurrent.ConcurrentHashMap()
}
